import { spawn } from "node:child_process";

const limit = 5 * 1024 * 1024;
const fail = (status,message) => Object.assign(new Error(message),{status});
export const mediaTypes = ["video/mp4","audio/mpeg"];
export const extensionFor = type => ({
  "application/pdf":"pdf","image/webp":"webp","video/mp4":"mp4","audio/mpeg":"mp3",
})[type] ?? "bin";

function run(binary,args,input,maxBytes,timeout) {
  return new Promise((resolve,reject)=>{
    const child = spawn(binary,args,{stdio:["pipe","pipe","ignore"],env:{PATH:"/usr/bin:/bin",LANG:"C"}});
    let size=0;
    const chunks=[];
    const stop = error => {child.kill("SIGKILL");reject(error);};
    const timer = setTimeout(()=>stop(fail(503,"Media processing timed out.")),timeout);
    child.on("error",()=>{clearTimeout(timer);reject(fail(503,"Media processing unavailable."));});
    child.stdin.on("error",()=>stop(fail(503,"Media input unavailable.")));
    child.stdout.on("data",chunk=>{
      size+=chunk.length;
      if (size>maxBytes) return stop(fail(413,"Processed resource exceeds the limit."));
      chunks.push(chunk);
    });
    child.on("close",code=>{clearTimeout(timer);resolve({code,bytes:Buffer.concat(chunks)});});
    child.stdin.end(input);
  });
}

export async function scanAttachment(bytes,execute=run) {
  const result = await execute("/usr/bin/clamscan",["--stdout","--no-summary","--alert-exceeds-max=yes","-"],bytes,4096,30000);
  if (result.code === 1) throw fail(415,"Resource failed the safety check.");
  if (result.code !== 0 || result.bytes.toString().trim() !== "stdin: OK") throw fail(503,"Resource scanning unavailable.");
}

export async function transcodeAttachment(bytes,type,execute=run) {
  const video = type === "video/mp4";
  const header = video ? bytes.subarray(4,8).toString()==="ftyp" :
    bytes.subarray(0,3).toString()==="ID3" || (bytes[0]===255 && (bytes[1]&224)===224);
  if (!mediaTypes.includes(type) || !header || bytes.length > limit) throw fail(415,"Choose a valid MP4 or MP3.");
  const args = ["-nostdin","-v","error","-xerror","-max_alloc","67108864","-protocol_whitelist","pipe",
    "-threads","1","-f",video?"mov":"mp3","-i","pipe:0","-map_metadata","-1","-map_chapters","-1","-sn","-dn",
    ...(video ? ["-map","0:v:0","-map","0:a:0?","-vf","scale=w='min(960,iw)':h=-2","-pix_fmt","yuv420p",
      "-c:v","libx264","-threads","1","-preset","veryfast","-c:a","aac","-movflags","frag_keyframe+empty_moov","-f","mp4"] :
      ["-map","0:a:0","-vn","-c:a","libmp3lame","-b:a","96k","-f","mp3"]),"pipe:1"];
  const result = await execute("/usr/bin/ffmpeg",args,bytes,limit,30000);
  if (result.code !== 0 || !result.bytes.length) throw fail(415,"Media could not be normalized.");
  return {bytes:result.bytes,contentType:type};
}

let busy = false;
export async function checkedAttachment(buffer,type,storage,processEvidence) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length>limit) throw fail(413,"Choose a file up to 5 MiB.");
  const media = mediaTypes.includes(type);
  if (media && (!storage.media || !storage.scan)) throw fail(415,"Private media unavailable.");
  if (!storage.scan) return processEvidence(buffer,type);
  if (busy) throw fail(429,"Another upload is being checked. Retry shortly.");
  busy=true;
  try {
    await storage.scan(buffer);
    const result = media ? await transcodeAttachment(buffer,type) : await processEvidence(buffer,type);
    await storage.scan(result.bytes);
    return result;
  } finally {busy=false;}
}
