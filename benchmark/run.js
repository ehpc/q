"use strict";

var fs = require("fs");
var path = require("path");
var groups = [];
var current;
var quick = process.env.Q_BENCHMARK_QUICK === "1";

global.suite = function (title, fn) {
    var parent = current;
    current = { title: title, options: { type: "adaptive", iterations: 100, mintime: 500, delay: 100 }, cases: [], before: [], after: [] };
    groups.push(current);
    fn();
    current = parent;
};
global.set = function (key, value) { current.options[key] = value; };
global.bench = function (title, fn) { current.cases.push({ title: title, fn: fn }); };
global.before = function (fn) { current.before.push(fn); };
global.after = function (fn) { current.after.push(fn); };
global.xsuite = function (title) { groups.push({ title: title, disabled: true }); };
global.xbench = function (title, fn) { current.cases.push({ title: title, fn: fn, disabled: true }); };

async function runHooks(hooks) {
    for (var hook of hooks) {
        await new Promise(function (resolve) {
            if (hook.length) hook(resolve);
            else resolve(hook());
        });
    }
}

function loadExports(spec) {
    Object.keys(spec).forEach(function (title) {
        var definition = spec[title];
        suite(title, function () {
            Object.keys(definition.options || {}).forEach(function (key) { set(key, definition.options[key]); });
            [].concat(definition.before || []).forEach(before);
            [].concat(definition.after || []).forEach(after);
            Object.keys(definition.bench || {}).forEach(function (name) { bench(name, definition.bench[name]); });
        });
    });
}

async function main() {
    var TinyBench = (await import("tinybench")).Bench;
    var args = process.argv.slice(2);
    var files = [];
    var style = "bdd";
    for (var i = 0; i < args.length; i++) {
        var arg = args[i];
        if (arg === "-h" || arg === "--help") {
            console.log("Usage: npm run benchmark -- [-I bdd|exports] [files...]");
            return;
        }
        if (arg === "-v" || arg === "--version") { console.log("tinybench 6.2.5"); return; }
        if (arg === "-I" || arg === "--interface") style = args[++i];
        else if (arg.indexOf("--interface=") === 0) style = arg.slice(12);
        else if (arg === "-R" || arg === "--reporter") i++;
        else if (arg.indexOf("--reporter=") === 0) continue;
        else if (arg.charAt(0) === "-") throw new Error("Unknown option: " + arg);
        else files.push(arg);
    }
    if (style !== "bdd" && style !== "exports") throw new Error("Unknown interface: " + style);
    if (!files.length) {
        files = fs.readdirSync(__dirname).filter(function (file) {
            return /\.js$/.test(file) && file !== "run.js";
        }).map(function (file) { return path.join(__dirname, file); });
    }
    files.forEach(function (file) {
        var spec = require(path.resolve(file));
        if (style === "exports") loadExports(spec);
    });
    var started = Date.now();
    var count = 0;
    var activeSuites = 0;
    for (var group of groups) {
        if (group.disabled) continue;
        activeSuites++;
        await runHooks(group.before);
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
            if (item.disabled) return;
            runner.add(item.title, function () {
                if (!item.fn.length) return item.fn();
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
        await runHooks(group.after);
        console.log("");
    }
    console.log("  Suites:  " + activeSuites);
    console.log("  Benches: " + count);
    console.log("  Elapsed: " + (Date.now() - started) + " ms");
}

main().catch(function (error) { console.error(error); process.exitCode = 1; });
