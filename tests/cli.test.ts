import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli/index";
import { parseArguments } from "../src/cli/arguments";
import { CleanPegGrammarLoader } from "../src/node/loaders";
import { TraceConsoleRenderer } from '../src/cli/TraceConsoleRenderer';

describe("Node CLI", () => {
  it("parses aliases and repeated modes", () => {
    expect(
      parseArguments([
        "benchmark",
        "-i",
        "input.txt",
        "--mode=default",
        "--mode",
        "speed",
      ]),
    ).toEqual({
      command: "benchmark",
      options: { input: "input.txt", mode: ["default", "speed"] },
    });
  });

  it("prints help and exits successfully", async () => {
    let output = "";
    const exitCode = await main(["--help"], {
      stdout: (text) => {
        output += text;
      },
      stderr: () => undefined,
      cwd: process.cwd(),
    });
    expect(exitCode).toBe(0);
    expect(output).toContain('Usage: pegloom-ts <command> [options]');
    expect(output).toContain("benchmark:compare");
  });

  it("loads grammar files through the Node adapter", async () => {
    const directory = await mkdtemp(join(tmpdir(), "pegloom-node-loader-"));
    try {
      const grammarPath = join(directory, "sample.cleanpeg");
      await writeFile(grammarPath, 'Start = "a" EOF', "utf8");
      const grammar = await new CleanPegGrammarLoader().fromFile(grammarPath);
      expect(grammar.parse("a").isSuccess()).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("replays older byte-offset traces against UTF-16 source text", () => {
    const output = new TraceConsoleRenderer().render(
      {
        input: { source: "😀<x>", length: Buffer.byteLength("😀<x>", "utf8") },
        steps: [
          {
            index: 0,
            phase: "enter",
            scope: "rule",
            target: { name: "Start" },
            frameId: 1,
            parentFrameId: null,
            offset: 4,
            endOffset: null,
            success: null,
            silent: false,
            depth: 0,
            path: [],
            message: "Start at offset 4",
          },
        ],
      },
      0,
      true,
    );
    expect(output).toContain("😀\u001b[1;33m<\u001b[0mx>");
  });

  it("exports parse and trace JSON and renders a trace snapshot", async () => {
    const directory = await mkdtemp(join(tmpdir(), "pegloom-cli-"));
    try {
      const grammarPath = join(directory, "sample.cleanpeg");
      const inputPath = join(directory, "input.txt");
      const tracePath = join(directory, "trace.json");
      await writeFile(grammarPath, 'Start = "😀é" EOF\nOther = "b"', "utf8");
      await writeFile(inputPath, "😀é", "utf8");
      let stdout = "";
      const io = {
        stdout: (text: string) => {
          stdout += text;
        },
        stderr: () => undefined,
        cwd: directory,
      };
      expect(
        await main(
          [
            "parse",
            `--grammar=${grammarPath}`,
            `--input=${inputPath}`,
            "--json-style=full",
          ],
          io,
        ),
      ).toBe(0);
      expect(JSON.parse(stdout)).toMatchObject({
        success: true,
        input: { length: 3 },
        parse: { finalOffset: 3 },
        matches: [{ name: "Start", text: "😀é" }],
      });
      stdout = "";
      expect(
        await main(
          [
            "trace",
            `--grammar=${grammarPath}`,
            `--input=${inputPath}`,
            `--output=${tracePath}`,
          ],
          io,
        ),
      ).toBe(0);
      const trace = JSON.parse(await readFile(tracePath, "utf8")) as {
        schema: string;
        input: { length: number };
        steps: unknown[];
      };
      expect(trace.schema).toBe("phpeg.trace.v1");
      expect(trace.input.length).toBe(3);
      expect(trace.steps.length).toBeGreaterThan(0);
      expect(
        await main(['step', `--trace=${tracePath}`, '--mode=matched'], io),
      ).toBe(0);
      expect(stdout).toContain('Pegloom TS trace viewer');
      expect(stdout).toContain('mode=matched');
      expect(stdout).toContain("Grammar");
      expect(stdout).toContain("Input");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
