"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var fromPairs_1 = __importDefault(require("lodash/fromPairs"));
var mapValues_1 = __importDefault(require("lodash/mapValues"));
function mapCollectionVersions(options) {
    var applicationVersions = fromPairs_1.default(options.mappings.map(function (mapping) { return [
        mapping.moduleVersion.getTime(),
        mapping,
    ]; }));
    var minimalModuleVersion = options.mappings.reduce(function (prev, curr) { return Math.min(prev, curr.moduleVersion.getTime()); }, new Date('2100-01-01').getTime());
    var minimalApplicationVersion = applicationVersions[minimalModuleVersion].applicationVersion;
    var collectionVersionTimestamp = function (collectionDefinition) { return collectionDefinition.version.getTime(); };
    var mapCollectionVersion = function (collectionName, collectionDefinition, versionTimestamp, options) {
        var mapping = applicationVersions[versionTimestamp];
        if (!mapping) {
            if (options.optional) {
                return null;
            }
            throw new Error("Could not map collection version of collection " +
                collectionName +
                " to application version: " +
                collectionDefinition.version.toISOString());
        }
        return __assign(__assign({}, collectionDefinition), { version: mapping.applicationVersion });
    };
    return mapValues_1.default(options.collectionDefinitions, function (latestCollectionDefinition, collectionName) {
        var oldHistory = latestCollectionDefinition.history || [];
        var history = oldHistory
            .map(function (pastCollectionDefinition) {
            var pastVersionTimestamp = collectionVersionTimestamp(pastCollectionDefinition);
            if (pastVersionTimestamp < minimalModuleVersion) {
                return null;
            }
            return mapCollectionVersion(collectionName, pastCollectionDefinition, pastVersionTimestamp, { optional: false });
        })
            .filter(function (entry) { return !!entry; });
        var latestVersionTimestamp = collectionVersionTimestamp(latestCollectionDefinition);
        var mapped = mapCollectionVersion(collectionName, latestCollectionDefinition, latestVersionTimestamp, { optional: !history.length });
        if (!mapped) {
            mapped = __assign(__assign({}, latestCollectionDefinition), { version: new Date(minimalApplicationVersion) });
        }
        return __assign(__assign({}, mapped), { history: history });
    });
}
exports.mapCollectionVersions = mapCollectionVersions;
//# sourceMappingURL=utils.js.map