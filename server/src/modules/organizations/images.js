export async function normalizeUpload(buffer) {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return null;
  }

  try {
    const metadata = await sharp(buffer, {
      failOn: "error",
      limitInputPixels: 16_000_000,
    }).metadata();
    const format = metadata.format;
    if (format !== "jpeg" && format !== "png" && format !== "webp") return null;

    let pipeline = sharp(buffer, {
      failOn: "error",
      limitInputPixels: 16_000_000,
    })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true });

    if (format === "png") pipeline = pipeline.png();
    else if (format === "webp") pipeline = pipeline.webp({ quality: 80 });
    else pipeline = pipeline.jpeg({ quality: 80 });

    return {
      buffer: await pipeline.toBuffer(),
      ext: format === "jpeg" ? "jpg" : format,
      contentType: format === "jpeg" ? "image/jpeg" : `image/${format}`,
    };
  } catch {
    return null;
  }
}
