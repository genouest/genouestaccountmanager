const winston = require('winston');
const logger = winston.loggers.get('gomngr');

const cfgsrv = require('../core/config.service.js');
let my_conf = cfgsrv.get_conf();
const CONFIG = my_conf;

const dbsrv = require('../core/db.service.js');

const redis = require('redis');
var redis_client = null;

if (process.env.MY_REDIS_HOST) {
    CONFIG.redis.host = process.env.MY_REDIS_HOST;
}
if (process.env.MY_REDIS_PORT) {
    CONFIG.redis.port = parseInt(process.env.MY_REDIS_PORT);
}

async function initRedis() {
    if (redis_client !== null) {
        return;
    }
    if (CONFIG.redis !== undefined && CONFIG.redis.host !== undefined && CONFIG.redis.host !== null) {
        let redis_cfg = {
            url: `redis://${CONFIG.redis.host}:${CONFIG.redis.port || 6379}`,
            socket: {
                connectTimeout: 5000,
                reconnectStrategy: function (retries) {
                    return new Error('Redis connection failed after ' + retries + ' retries');
                }
            }
        };
        logger.info('Using Redis', redis_cfg);
        redis_client = redis.createClient(redis_cfg);
        redis_client.on('error', (err) => logger.debug('Redis client error', err));
        try {
            await redis_client.connect();
        } catch (err) {
            logger.warn('Failed to connect to Redis', err);
            try {
                redis_client.destroy();
            } catch (e) {
                // I ignore the potential error because the client was failing to connect anyway
            }
            redis_client = null;
        }
    } else {
        logger.warn('Using db id mngt, may create issue in case of multi-process !');
    }
}

const ID_STRATEGY_INCR = 0;
const ID_STRATEGY_POOL = 1;

var ID_STRATEGY = ID_STRATEGY_INCR;

var userIds = [];
var groupIds = [];
var idsLoaded = false;

exports.isInitOver = async function () {
    await initRedis();
    if (redis_client !== null) {
        let res = await redis_client.get('my:ids:set');
        return res !== undefined && res === 'done';
    } else {
        return idsLoaded === true;
    }
};

// To be loaded at init, should wait for it to end
exports.loadAvailableIds = async function (strategy) {
    if (strategy !== undefined) {
        ID_STRATEGY = strategy;
    }
    await initRedis();
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        await redis_client.del('my:ids:set');
        await redis_client.del('my:ids:user');
        await redis_client.del('my:ids:group');
        return _loadAvailableIds();
    } else {
        return _loadAvailableIds();
    }
};

async function _loadAvailableIds() {
    if (idsLoaded) {
        return false;
    }

    if (CONFIG.general.minuid === undefined) {
        logger.warn('Min and max user ids not defined in config, using some defaults (10000/40000)');
        CONFIG.general.minuid = 10000;
        CONFIG.general.maxuid = 40000;
    }
    if (CONFIG.general.mingid === undefined) {
        logger.warn('Min and max group ids not defined in config, using some defaults (10000/40000)');
        CONFIG.general.mingid = 10000;
        CONFIG.general.maxgid = 40000;
    }

    if (redis_client === null) {
        idsLoaded = true;
        return false;
    }

    logger.info('Loading available ids....');
    let users = await dbsrv.mongo_users().find().toArray();
    logger.info('Check existing users');
    let usedIds = [];
    let maxUsedId = CONFIG.general.minuid;
    for (let i = 0; i < users.length; i++) {
        let user = users[i];
        if (user.uidnumber !== undefined && user.uidnumber > 0) {
            usedIds.push(user['uidnumber']);
            if (user['uidnumber'] > maxUsedId) {
                maxUsedId = user['uidnumber'];
            }
        }
    }

    if (ID_STRATEGY === ID_STRATEGY_POOL) {
        for (let j = CONFIG.general.minuid; j < CONFIG.general.maxuid; j++) {
            if (usedIds.indexOf(j) === -1) {
                if (redis_client !== null) {
                    await redis_client.rPush('my:ids:user', String(j));
                } else {
                    userIds.push(j);
                }
            }
        }
    } else {
        await redis_client.set('my:ids:user', String(maxUsedId));
    }
    let groups = await dbsrv.mongo_groups().find().toArray();
    logger.info('Check existing groups');
    let usedGIds = [];
    let maxUsedGId = CONFIG.general.mingid;
    for (let i = 0; i < groups.length; i++) {
        let group = groups[i];
        if (group.gid !== undefined && group.gid > 0) {
            usedGIds.push(group['gid']);
            if (group.gid > maxUsedGId) {
                maxUsedGId = group.gid;
            }
        }
    }

    if (ID_STRATEGY === ID_STRATEGY_POOL) {
        for (let j = CONFIG.general.mingid; j < CONFIG.general.maxgid; j++) {
            if (usedGIds.indexOf(j) === -1) {
                if (redis_client !== null) {
                    await redis_client.rPush('my:ids:group', String(j));
                } else {
                    groupIds.push(j);
                }
            }
        }
    } else {
        await redis_client.set('my:ids:group', String(maxUsedGId));
    }
    logger.info('Available ids loaded, application is ready');
    await redis_client.set('my:ids:set', 'done');
    // eslint-disable-next-line require-atomic-updates
    idsLoaded = true;
    return true;
}

exports.getUserAvailableId = function () {
    if (redis_client === null) {
        return _getUsersMaxId(CONFIG.general.minuid);
    }
    return _getAvailableId(0);
};

exports.getGroupAvailableId = function () {
    if (redis_client === null) {
        return _getGroupsMaxId(CONFIG.general.mingid);
    }
    return _getAvailableId(1);
};

async function _getUsersMaxId(minID) {
    let minUserID = minID;
    let data = await dbsrv
        .mongo_users()
        .find({}, { limit: 1, sort: { uidnumber: -1 } })
        .toArray();
    if (!data) {
        return minUserID;
    }
    if (data.length > 0) {
        minUserID = data[0].uidnumber + 1;
    }
    if (minUserID < minID) {
        minUserID = minID;
    }
    return minUserID;
}

async function _getGroupsMaxId(minID) {
    let minGroupID = minID;
    let data = await dbsrv
        .mongo_groups()
        .find({}, { limit: 1, sort: { gid: -1 } })
        .toArray();
    if (!data) {
        return minGroupID;
    }
    if (data.length > 0) {
        minGroupID = data[0].gid + 1;
    }
    if (minGroupID < minID) {
        minGroupID = minID;
    }
    return minGroupID;
}

async function _getAvailableId(objType) {
    if (redis_client !== null) {
        let key = 'my:ids:user';
        if (objType === 1) {
            key = 'my:ids:group';
        }
        if (ID_STRATEGY == ID_STRATEGY_POOL) {
            let res = await redis_client.lPop(key);
            if (res === null) {
                throw new Error('no id available');
            } else {
                return res;
            }
        } else {
            let res = await redis_client.incr(key);
            return res;
        }
    } else {
        throw new Error('no redis client');
    }
}

exports.getNumberOfUserAvailableIds = async function () {
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        let res = await redis_client.lLen('my:ids:user');
        return res;
    } else {
        return -1;
    }
};
exports.getNumberOfGroupAvailableIds = async function () {
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        let res = await redis_client.lLen('my:ids:group');
        return res;
    } else {
        return -1;
    }
};

exports.freeUserId = function (id) {
    return _freeId(0, id);
};

exports.freeGroupId = function (id) {
    return _freeId(1, id);
};

exports.freeUsers = async function () {
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        await redis_client.del('my:ids:user');
    }
};

exports.freeGroups = async function () {
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        await redis_client.del('my:ids:group');
    }
};

async function _freeId(objType, id) {
    if (redis_client !== null && ID_STRATEGY === ID_STRATEGY_POOL) {
        if (id === undefined || id === null || id < 0) {
            return;
        }
        let key = 'my:ids:user';
        if (objType === 1) {
            key = 'my:ids:group';
        }
        await redis_client.lPush(key, String(id));
    }
}

exports.user_locked = async function (user) {
    if (redis_client !== null) {
        let res = await redis_client.get('my:lock:' + user);
        if (res && parseInt(res) >= 3) {
            return true;
        } else {
            return false;
        }
    } else {
        return false;
    }
};

exports.user_lock_remaining_time = async function (user) {
    if (redis_client !== null) {
        let res = await redis_client.get(`my:lock:${user}:last`);
        if (res) {
            let bansec = 3600;
            if (CONFIG.general.bansec) {
                bansec = CONFIG.general.bansec;
            }
            let remains = parseInt(res) + 1000 * bansec - Date.now();
            return remains / 1000;
        } else {
            return 0;
        }
    } else {
        return 0;
    }
};

exports.user_lock = async function (user) {
    let bansec = 3600;

    if (CONFIG.general.bansec) {
        bansec = CONFIG.general.bansec;
    }

    if (redis_client !== null) {
        let res = await redis_client.incr('my:lock:' + user);
        await redis_client.set(`my:lock:${user}:last`, String(Date.now()));
        await redis_client.expire(`my:lock:${user}:last`, bansec);
        await redis_client.expire('my:lock:' + user, bansec);
        return res;
    } else {
        return 0;
    }
};

exports.user_unlock = async function (user) {
    if (redis_client !== null) {
        await redis_client.del(`my:lock:${user}:last`);
        await redis_client.del('my:lock:' + user);
    }
};
