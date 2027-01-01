import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const directory = resolve(import.meta.dirname, "../docs/demo-recording");
const source = resolve(directory, "sourcepath-real-demo.mp4");
const destination = resolve(directory, "sourcepath-real-demo-short.mp4");
const firstEnd = 12.5;
const secondStart = 34.0;
const sourceEnd = 39.2;
const filter = [
  `[0:v]trim=start=0:end=${firstEnd},setpts=PTS-STARTPTS[first]`,
  `[0:v]trim=start=${secondStart}:end=${sourceEnd},setpts=PTS-STARTPTS[second]`,
  `[first][second]concat=n=2:v=1:a=0,` +
    "drawbox=x=500:y=8:w=650:h=47:color=0x211d32@0.97:t=fill:enable='between(t,12.25,15.3)'," +
    "drawtext=font=Arial:text='Retrieval wait shortened - real result':fontcolor=white:fontsize=26:x=525:y=16:enable='between(t,12.25,15.3)'[video]",
].join(";");

const conversion = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    source,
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
    destination,
  ],
  { encoding: "utf8" },
);
if (conversion.error || conversion.status !== 0) {
  throw new Error(conversion.error?.message || conversion.stderr.slice(-2000));
}
console.log(destination);
