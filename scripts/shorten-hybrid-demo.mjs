import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const directory = resolve(import.meta.dirname, "../docs/demo-recording");
const input = resolve(directory, "hybrid-demo-full.mp4");
const output = resolve(directory, "hybrid-demo-short.mp4");
const filter = [
  "[0:v]trim=start=4:end=14,setpts=PTS-STARTPTS,crop=1200:1080:720:0[first]",
  "[0:v]trim=start=38:end=43.2,setpts=PTS-STARTPTS,crop=800:720:1120:200,scale=1200:1080[second]",
  "[first][second]concat=n=2:v=1:a=0," +
    "drawbox=x=210:y=8:w=780:h=48:color=0x211d32@0.97:t=fill:enable='between(t,9.7,12.7)'," +
    "drawtext=font=Arial:text='Retrieval wait shortened - real hybrid result':fontcolor=white:fontsize=27:x=230:y=17:enable='between(t,9.7,12.7)'[video]",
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
