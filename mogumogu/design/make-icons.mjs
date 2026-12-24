// 元の絵（icon-original.webp）から各サイズのアイコンを作る： node design/make-icons.mjs
import sharp from "sharp";

const src = "design/icon-original.webp";
const png = (size, out) => sharp(src).resize(size, size, { fit: "cover" }).flatten({ background: "#006034" }).png({ palette: true, quality: 90 }).toFile(out);

await png(512, "src/app/icon.png");
await png(180, "src/app/apple-icon.png");
await png(192, "public/icon-192.png");
// Android は丸などに切り抜くので、絵を小さくして周りを背景で広げる（スプーンとフォークが切れない）
await sharp(src)
  .resize(400, 400, { fit: "cover" })
  .flatten({ background: "#006034" })
  .extend({ top: 56, bottom: 56, left: 56, right: 56, extendWith: "copy" })
  .png({ palette: true, quality: 90 })
  .toFile("public/icon-maskable-512.png");
