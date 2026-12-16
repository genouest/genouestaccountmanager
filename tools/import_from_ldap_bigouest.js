var CONFIG = require('config');
const process = require('process');
var myldap = require('ldapjs');
var Promise = require('promise');
const commandLineArgs = require('command-line-args');
const getUsage = require('command-line-usage');


const optionDefinitions = [
    { name: 'help', description: 'Display this usage guide.', alias: 'h', type: Boolean},
    { name: 'test', alias: 't', type: Boolean, description: 'do not import in db, just list what would be added' },
    { name: 'import', alias: 'i', type: Boolean, description: 'import in db (only users/groups/projects not already in db)' },
    { name: 'admin', alias: 'a', type: String, description: 'admin user id'}
];

const sections = [
    {header: 'Import LDAP in gomngr', content: 'Imports LDAP users, groups and projects that are not yet in the gomngr db. Existing db entries are never modified.'},
    {header: 'Options', optionList: optionDefinitions}
];

const usage = getUsage(sections);

const commands = commandLineArgs(optionDefinitions);

if(commands.help || (commands.test === undefined && commands.import === undefined)){
    console.info(usage);
    process.exit(0);
}
if(commands.import && commands.admin===undefined){
    console.error("missing admin option for import");
    process.exit(1);
}

var monk = require('monk'),
    db = monk(CONFIG.mongo.host+':'+CONFIG.mongo.port+'/'+CONFIG.general.db),
    groups_db = db.get('groups'),
    projects_db = db.get('projects'),
    users_db = db.get('users');

var ldap_groups = {};
var ldap_secondary_groups = {};
var ldap_user_projects = {};
ldap_user_projects[commands.admin] = [];
var ldap_nb_users = 0;
var ldap_managed_users = 0;
var errors = [];

// Candidates collected from LDAP (filtered against mongo before insertion)
var mongo_users = [];
var mongo_groups = [];
var mongo_projects = [];

var client = myldap.createClient({
    url: 'ldap://' +  CONFIG.ldap.host
});

var cliopts = {
    scope: 'sub'
};

client.bind(CONFIG.ldap.admin_cn + ',' + CONFIG.ldap.admin_dn, CONFIG.ldap.admin_password, function(err) {
    if (err)
    {
        console.error('error: ', err);
        process.exit(1);
    }
});

console.log("Search for groups");
client.search('ou=groups,' + CONFIG.ldap.dn, cliopts, function(err, groups) {
    if (err) {
        console.error('Group search error: ', err);
        process.exit(1);
    }
    groups.on('searchEntry', function(entry) {
        console.debug('Group entry: ' + JSON.stringify(entry.object));
        record_group(entry.object);
    });
    groups.on('searchReference', function(referral) {
        console.debug('Group referral: ' + referral.uris.join());
    });
    groups.on('page', function(result) {
        console.log('Group page end: ' + result.status);
    });
    groups.on('error', function(err) {
        console.error('Group error: ', err);
    });
    groups.on('end', function(result) {
        console.debug('LDAP group status: ' + result.status);
        search_users();
    });
});

function record_group(group){
    if(! group.dn.startsWith("cn") || group.objectClass.indexOf("posixGroup") == -1 || group.dn.includes("ou=user-groups")) {return;}
    console.info("manage group: " + group.dn);
    ldap_groups[parseInt(group.gidNumber)] = group;

    var memberArray = [];
    if(group.memberUid !== undefined)
    {
        if (Array.isArray(group.memberUid))
        {
            memberArray = group.memberUid;
        } else { // should be a string with the unique member
            memberArray = [group.memberUid];
        }
    }

    if (group.dn.includes("ou=projects"))
    {
        for(var j=0;j<memberArray.length;j++){
            if(ldap_user_projects[memberArray[j]] === undefined){ ldap_user_projects[memberArray[j]]=[];}
            ldap_user_projects[memberArray[j]].push(group.cn);
        }
    } else {
        for(var i=0;i<memberArray.length;i++){
            if(ldap_secondary_groups[memberArray[i]] === undefined){ ldap_secondary_groups[memberArray[i]]=[];}
            ldap_secondary_groups[memberArray[i]].push(group.cn);
        }
    }

    var group_owner = "";
    if (memberArray.length > 0) {
        group_owner = memberArray[0];
    }
    else {
        console.warn("Group :" + group.cn + " does not have any member, owner left empty");
    }

    if (group.dn.includes("ou=projects"))
    {
        mongo_projects.push({
            id: group.cn,
            owner: group_owner,
            expire: new Date().getTime() + 1000*3600*24*365,
            group: group.cn,
            description: "imported from ldap",
            path: "",
            orga: "",
            access : "Group"
        });
    }
    else
    {
        mongo_groups.push({
            name: group.cn,
            gid: parseInt(group.gidNumber),
            owner: group_owner
        });
    }
}

function search_users(){
    console.log("now search for users");
    client.search('ou=people,' + CONFIG.ldap.dn, cliopts, function(err, users) {
        if (err) {
            console.error('User search error: ', err);
            process.exit(1);
        }
        users.on('searchEntry', function(entry) {
            console.debug('User entry: ' + JSON.stringify(entry.object));
            ldap_nb_users += 1;
            record_user(entry.object);
        });
        users.on('searchReference', function(referral) {
            console.debug('User referral: ' + referral.uris.join());
        });
        users.on('page', function(result) {
            console.log('User page end: ' + result.status);
        });
        users.on('error', function(err) {
            console.error('User error: ', err);
        });
        users.on('end', function(result) {
            mongo_imports().then(function(){
                console.info('LDAP user status: ' + result.status);
                console.info("New users are put in active status for 1 year");
                console.info("Number of valid LDAP users: ", ldap_managed_users);
                console.info("[Errors] ", errors);
                process.exit(0);
            }).catch(function(e){
                console.error('Import failed: ', e);
                process.exit(1);
            });
        });
    });
}

function record_user(user){
    if(! user.uid || user.uid == ""){
        console.warn("[SKIP] Invalid Uid for user ", user.uid, ",DN= ", user.dn);
        return;
    }

    if(! user.cn || user.cn == ""){
        console.warn("[SKIP] Invalid Cn for user ", user.cn, ",DN= ", user.dn);
        return;
    }

    var is_fake = false;
    if(! user.mail || user.mail == ""){
        console.warn("User ", user.uid, " has not email declared, tagging user as a fake/service user");
        is_fake = true;
    }

    var regkey = Math.random().toString(36).substring(7);
    var uid = parseInt(user.uidNumber);
    var gid = parseInt(user.gidNumber);

    if(ldap_groups[gid] === undefined) {
        console.warn("User ", user.uid, " has no valid group id: ", gid);
        if(CONFIG.general.use_group_in_path)
        {
            console.warn("[SKIP] User ", user.uid," as group are needed for home path");
            return;
        }
    }

    var secondary_groups = ldap_secondary_groups[user.uid];
    if(secondary_groups === undefined){
        secondary_groups = [];
    }

    var projects = ldap_user_projects[user.uid];
    if(projects === undefined){
        projects = [];
    }

    // Bypass this for now
    //if(! user.homeDirectory || ! user.homeDirectory.startsWith(CONFIG.general.home)) {
    //    errors.push(user.uid + " home base dir != " + CONFIG.general.home);
    //    console.warn("[SKIP] ", user.uid, " invalid home dir");
    //    return;
    //}

    var go_user = {
        status: "Active",
        uid: user.uid,
        firstname: user.givenName,
        lastname: user.sn,
        email: user.mail,
        address: "Unknown",
        lab: "Unknown",
        responsible: "Unknown",
        group: (!CONFIG.general.disable_user_group && ldap_groups[gid]) ? ldap_groups[gid].cn : '',
        secondarygroups: secondary_groups,
        projects: projects,
        home: user.homeDirectory,
        maingroup: CONFIG.general.default_main_group,
        why: "",
        ip: "",
        regkey: regkey,
        is_internal: false,
        is_fake: is_fake,
        uidnumber: uid,
        gidnumber: gid,
        cloud: false,
        duration: '1 year',
        expiration: new Date().getTime() + 1000*3600*24*365,
        loginShell: user.loginShell,
        history: []
    };
    ldap_managed_users += 1;
    mongo_users.push(go_user);
}

/*
 * Keep only the items whose key is not already present in the collection.
 */
function only_new(collection, key, items, label) {
    return Promise.all(items.map(function(item){
        var query = {};
        query[key] = item[key];
        return collection.findOne(query).then(function(existing){
            if (existing) {
                console.debug('[EXISTS] ' + label + ' ' + item[key] + ' already in db, left untouched');
                return null;
            }
            return item;
        });
    })).then(function(results){
        return results.filter(function(item){ return item !== null; });
    });
}

/*
 * Insert items one at a time, and report which ones were really added.
 */
function insert_all(collection, items, label, key) {
    if (!commands.import) {
        items.forEach(function(item){
            console.info('[TEST] would add ' + label + ' ' + item[key]);
        });
        return Promise.resolve(0);
    }
    return Promise.all(items.map(function(item){
        return collection.insert(item).then(function(){
            console.info('[ADD] ' + label + ' ' + item[key]);
            return 1;
        }).catch(function(e){
            console.error('during ' + label + ' import in db: ', item[key], e);
            errors.push(label + ' ' + item[key] + ': ' + e);
            return 0;
        });
    })).then(function(results){
        return results.reduce(function(a, b){ return a + b; }, 0);
    });
}

var mongo_imports = function(){
    var new_groups, new_projects, new_users;

    /* Groups first, then projects, then users */
    return only_new(groups_db, 'name', mongo_groups, 'group').then(function(res){
        new_groups = res;
        return only_new(projects_db, 'id', mongo_projects, 'project');
    }).then(function(res){
        new_projects = res;
        return only_new(users_db, 'uid', mongo_users, 'user');
    }).then(function(res){
        new_users = res;
        return insert_all(groups_db, new_groups, 'group', 'name');
    }).then(function(nb){
        console.info('Groups: ' + new_groups.length + ' new, ' + (mongo_groups.length - new_groups.length) + ' already in db' + (commands.import ? ', ' + nb + ' inserted' : ''));
        return insert_all(projects_db, new_projects, 'project', 'id');
    }).then(function(nb){
        console.info('Projects: ' + new_projects.length + ' new, ' + (mongo_projects.length - new_projects.length) + ' already in db' + (commands.import ? ', ' + nb + ' inserted' : ''));
        return insert_all(users_db, new_users, 'user', 'uid');
    }).then(function(nb){
        console.info('Users: ' + new_users.length + ' new, ' + (mongo_users.length - new_users.length) + ' already in db' + (commands.import ? ', ' + nb + ' inserted' : ''));
        return true;
    });
};
