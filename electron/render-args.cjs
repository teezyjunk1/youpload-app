/** Turns the sound into AAC: QuickTime and Quick Look play an MP3 inside an MP4 without any sound. */
function soundArgs({ audio, bitrate, output }) {
  return ['-y', '-i', audio, '-map', '0:a:0', '-c:a', 'aac', '-b:a', bitrate, output];
}

/** Seconds of sound FFmpeg wrote, from the last progress line of its log. */
function writtenSeconds(log) {
  const last = [...log.matchAll(/time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/g)].pop();
  return last ? Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]) : 0;
}

/**
 * One picture for as long as the sound plays, one frame a second.
 * The length is given outright: with -shortest, FFmpeg 9 adds 15 silent seconds or more.
 */
function videoArgs({ image, sound, seconds, width, height, crf, output }) {
  const fit = `gte(iw/ih,${width}/${height})`;
  const filter = [
    `scale=w='if(${fit},${width},-2)':h='if(${fit},-2,${height})':out_range=tv`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:eval=frame`,
    'format=yuv420p',
  ].join(',');
  return [
    '-y',
    '-loop', '1',
    '-framerate', '1',
    '-t', String(Math.max(1, Math.ceil(seconds))),
    '-i', image,
    '-i', sound,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-tune', 'stillimage',
    '-preset', 'ultrafast',
    '-crf', String(crf),
    '-c:a', 'copy',
    '-vf', filter,
    '-r', '1',
    output,
  ];
}

module.exports = { soundArgs, writtenSeconds, videoArgs };
