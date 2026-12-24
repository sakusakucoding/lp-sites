"use client";

import { useRef, useState } from "react";
import { finishUpload, startUpload } from "@/app/admin/actions";
import type { FileRow } from "@/lib/resources";
import { FILE_TYPES, formatSize } from "@/lib/model";
import { Glyph } from "../glyphs";

/** 資料を選んでアップロードする。終わるとファイルの番号が返り、保存すると載る */
export function Upload({ eventId, images, label, onDone }: { eventId: string; images?: boolean; label: string; onDone: (f: FileRow) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const types = Object.keys(FILE_TYPES).filter((t) => !images || t.startsWith("image/"));

  async function send(file: File | undefined) {
    if (!file) return;
    setError("");
    setPercent(0);
    try {
      const s = await startUpload(eventId, { size: file.size, type: file.type });
      if (s.error || !s.url || !s.path) throw new Error(s.error);
      await put(s.url, file, setPercent);
      const f = await finishUpload(eventId, { path: s.path, name: file.name });
      if (f.error || !f.file) throw new Error(f.error);
      onDone(f.file);
    } catch (e) {
      setError((e instanceof Error && e.message) || "アップロードできませんでした。もう一度お試しください。");
    } finally {
      setPercent(null);
    }
  }

  return (
    <div className="uploader">
      <input ref={input} type="file" hidden accept={types.join(",")} aria-label={label} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" className="btn-sub" disabled={percent !== null} onClick={() => input.current?.click()}>
        <Glyph name={images ? "image" : "file"} />{percent === null ? label : `送っています… ${percent}%`}
      </button>
      {error ? <p role="alert" className="error">{error}</p> : null}
    </div>
  );
}

function put(url: string, file: File, onProgress: (n: number) => void): Promise<void> {
  return new Promise((ok, ng) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    x.onload = () => (x.status < 300 ? ok() : ng(new Error("")));
    x.onerror = () => ng(new Error(""));
    x.send(file);
  });
}

export const FileChip = ({ file }: { file: FileRow }) => (
  <p className="file-chip"><Glyph name={file.mime.startsWith("image/") ? "image" : "file"} /><span>{file.name}</span><small>{formatSize(file.size)}</small></p>
);
