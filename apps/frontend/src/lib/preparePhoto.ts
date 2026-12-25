// The longest side of an uploaded route photo, in pixels.
export const MAX_PHOTO_SIDE = 2000;
const JPEG_QUALITY = 0.85;

// Turns a photo from the camera or the disk into the JPEG the API takes:
// upright (EXIF orientation applied), at most MAX_PHOTO_SIDE on the longer side,
// and without metadata such as the GPS position, which re-encoding drops.
// Rejects when the browser cannot read the file.
export const preparePhoto = async (file: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("No 2D canvas");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the photo"))), "image/jpeg", JPEG_QUALITY);
  });
};
