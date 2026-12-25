// A multipart/form-data body with one file, for app.inject().
export const multipartFile = (
  field: string,
  fileName: string,
  contentType: string,
  content: Buffer,
): { payload: Buffer; headers: { "content-type": string } } => {
  const boundary = "----minotaur-test-boundary";
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${fileName}"\r\nContent-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([head, content, tail]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
};
