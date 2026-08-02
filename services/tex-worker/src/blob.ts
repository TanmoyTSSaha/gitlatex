import { del, get, put } from "@vercel/blob";

function blobOpts() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const storeId = process.env.BLOB_STORE_ID;
  return {
    ...(token ? { token } : {}),
    ...(storeId ? { storeId } : {}),
  };
}

export async function getObjectBuffer(pathname: string): Promise<Buffer> {
  const result = await get(pathname, { access: "private", ...blobOpts() });
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error(`Blob object missing or not found: ${pathname}`);
  }
  const reader = result.stream.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export async function putBytes(
  pathname: string,
  body: Buffer | string,
  contentType: string,
): Promise<void> {
  await put(pathname, body, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    ...blobOpts(),
  });
}

export async function deleteObject(pathname: string): Promise<void> {
  await del(pathname, blobOpts());
}
