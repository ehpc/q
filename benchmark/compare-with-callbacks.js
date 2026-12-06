"use strict";

var Q = require("../q");
var fs = require("fs");

module.exports = function (Bench, quick) {
    var common = {
        time: quick ? 0 : 500,
        iterations: quick ? 1 : 100,
        warmup: false,
        throws: true,
        teardown: function () { return new Promise(function (resolve) { setTimeout(resolve, quick ? 0 : 100); }); }
    };
    var single = new Bench(common);
    var readFile = new Bench(Object.assign({}, common, {
        iterations: quick ? 1 : 1000,
        teardown: function () { return new Promise(function (resolve) { setTimeout(resolve, quick ? 0 : 1000); }); }
    }));
    var parallel = new Bench(common);
    var denodeified = Q.denodeify(fs.readFile);
    var numberOfOps = 1000;

    single.add("with an immediately-fulfilled promise", function () {
        return new Promise(function (resolve, reject) { Q().then(resolve, reject); });
    });
    single.add("with direct setImmediate usage", function () {
        return new Promise(function (resolve) { setImmediate(resolve); });
    });
    single.add("with direct setTimeout(…, 0)", function () {
        return new Promise(function (resolve) { setTimeout(resolve, 0); });
    });

    readFile.add("directly, with callbacks", function () {
        return new Promise(function (resolve, reject) {
            fs.readFile(__filename, function (err) { if (err) reject(err); else resolve(); });
        });
    });
    readFile.add("with Q.nfcall", function () {
        return new Promise(function (resolve, reject) { Q.nfcall(fs.readFile, __filename).then(resolve, reject); });
    });
    readFile.add("with a Q.denodeify\u0027ed version", function () {
        return new Promise(function (resolve, reject) { denodeified(__filename).then(resolve, reject); });
    });
    readFile.add("with manual usage of deferred.makeNodeResolver", function () {
        return new Promise(function (resolve, reject) {
            var deferred = Q.defer();
            fs.readFile(__filename, deferred.makeNodeResolver());
            deferred.promise.then(resolve, reject);
        });
    });

    function makeCounter(desiredCount, resolve) {
        var soFar = 0;
        return function () { if (++soFar === desiredCount) resolve(); };
    }
    parallel.add("with immediately-fulfilled promises", function () {
        return new Promise(function (resolve) {
            var counter = makeCounter(numberOfOps, resolve);
            for (var i = 0; i < numberOfOps; ++i) Q().then(counter);
        });
    });
    parallel.add("with direct setImmediate usage", function () {
        return new Promise(function (resolve) {
            var counter = makeCounter(numberOfOps, resolve);
            for (var i = 0; i < numberOfOps; ++i) setImmediate(counter);
        });
    });

    return [
        { name: "A single simple async operation", benchmark: single },
        { name: "A fs.readFile", benchmark: readFile },
        { name: "1000 operations in parallel", benchmark: parallel }
    ];
};
