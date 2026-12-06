"use strict";

var Q = require("../q");

module.exports = function (Bench, quick) {
    var chaining = new Bench({
        time: quick ? 0 : 500,
        iterations: quick ? 1 : 100,
        warmup: false,
        throws: true,
        teardown: function () { return new Promise(function (resolve) { setTimeout(resolve, quick ? 0 : 100); }); }
    });
    var numberToChain = 1000;

    chaining.add("Chaining many already-fulfilled promises together", function () {
        return new Promise(function (resolve, reject) {
            var currentPromise = Q();
            for (var i = 0; i < numberToChain; ++i) {
                currentPromise = currentPromise.then(function () { return Q(); });
            }
            currentPromise.then(resolve, reject);
        });
    });

    chaining.add("Chaining and then fulfilling the end of the chain", function () {
        return new Promise(function (resolve, reject) {
            var deferred = Q.defer();
            var currentPromise = deferred.promise;
            for (var i = 0; i < numberToChain; ++i) {
                (function () {
                    var promiseToReturn = currentPromise;
                    currentPromise = Q().then(function () { return promiseToReturn; });
                }());
            }
            currentPromise.then(resolve, reject);
            deferred.resolve();
        });
    });

    return [{ name: "Chaining", benchmark: chaining }];
};
