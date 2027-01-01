import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const directory = resolve(import.meta.dirname, "../docs/demo-recording");
const input = resolve(directory, "rag-demo-full.mp4");
const output = resolve(directory, "rag-demo-short.mp4");
const filter = [
  "[0:v]trim=start=3:end=16,setpts=PTS-STARTPTS,crop=1350:900:250:0,scale=1200:800,pad=1200:1080:0:140:color=0x10131b[first]",
  "[0:v]trim=start=37:end=45.5,setpts=PTS-STARTPTS,crop=590:590:1010:190,scale=1080:1080,pad=1200:1080:60:0:color=0x10131b[second]",
  "[first][second]concat=n=2:v=1:a=0," +
    "drawbox=x=150:y=20:w=900:h=56:color=0x211d32@0.97:t=fill:enable='between(t,13,16)'," +
    "drawtext=font=Arial:text='Retrieval and generation wait shortened - real response':fontcolor=white:fontsize=26:x=170:y=34:enable='between(t,13,16)'[video]",
].join(";");
const result = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    input,
    "-filter_complex",
    filter,
    "-map",
    "[video]",
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "19",
    "-preset",
    "medium",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    output,
  ],
  { encoding: "utf8" },
);
if (result.error || result.status !== 0)
  throw new Error(result.error?.message || result.stderr.slice(-2000));
console.log(output);
