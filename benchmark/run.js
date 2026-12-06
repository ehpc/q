"use strict";

async function main() {
    var Bench = (await import("tinybench")).Bench;
    var quick = process.env.Q_BENCHMARK_QUICK === "1";
    var groups = require("./compare-with-callbacks")(Bench, quick)
        .concat(require("./scenarios")(Bench, quick));
    var started = Date.now();
    var count = 0;
    for (var group of groups) {
        console.log("                       " + group.name);
        var results = await group.benchmark.run();
        results.forEach(function (task) {
            if (task.result.state !== "completed") throw new Error("Benchmark did not complete: " + task.name);
            var ops = task.result.throughput.mean;
            if (!Number.isFinite(ops) || ops <= 0) throw new Error("Invalid benchmark throughput: " + task.name);
            var display = ops < 1 ? ops.toPrecision(3) : Math.round(ops).toLocaleString("en-US");
            console.log(display + " op/s ⨠ " + task.name);
            count++;
        });
        console.log("");
    }
    console.log("  Suites:  " + groups.length);
    console.log("  Benches: " + count);
    console.log("  Elapsed: " + (Date.now() - started) + " ms");
}

main().catch(function (error) { console.error(error); process.exitCode = 1; });