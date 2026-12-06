"use strict";

var fs = require("fs");
var path = require("path");
var groups = [];
var current;
var quick = process.env.Q_BENCHMARK_QUICK === "1";

global.suite = function (title, fn) {
    var parent = current;
    current = { title: title, options: { type: "adaptive", iterations: 100, mintime: 500, delay: 100 }, cases: [] };
    groups.push(current);
    fn();
    current = parent;
};
global.set = function (key, value) { current.options[key] = value; };
global.bench = function (title, fn) { current.cases.push({ title: title, fn: fn }); };

async function main() {
    var TinyBench = (await import("tinybench")).Bench;
    var files = process.argv.slice(2);
    if (!files.length) {
        files = fs.readdirSync(__dirname).filter(function (file) {
            return /\.js$/.test(file) && file !== "run.js";
        }).map(function (file) { return path.join(__dirname, file); });
    }
    files.forEach(function (file) { require(path.resolve(file)); });
    var started = Date.now();
    var count = 0;
    for (var group of groups) {
        console.log("                       " + group.title);
        var options = group.options;
        var delay = quick ? 0 : options.delay;
        var runner = new TinyBench({
            time: quick || options.type === "static" ? 0 : options.mintime,
            iterations: quick ? 1 : options.iterations,
            warmup: false,
            throws: true,
            teardown: function () { return new Promise(function (resolve) { setTimeout(resolve, delay); }); }
        });
        group.cases.forEach(function (item) {
            runner.add(item.title, function () {
                return new Promise(function (resolve) { item.fn(resolve); });
            });
        });
        var results = await runner.run();
        results.forEach(function (task) {
            if (task.result.state !== "completed") throw new Error("Benchmark did not complete: " + task.name);
            var ops = Math.round(1000 / task.result.period);
            console.log(String(ops).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " op/s ⨠ " + task.name);
            count++;
        });
        console.log("");
    }
    console.log("  Suites:  " + groups.length);
    console.log("  Benches: " + count);
    console.log("  Elapsed: " + (Date.now() - started) + " ms");
}

main().catch(function (error) { console.error(error); process.exitCode = 1; });
