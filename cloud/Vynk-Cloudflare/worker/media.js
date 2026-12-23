// File names are unique and never overwritten. D1 membership and expiration
// checks run before retrieval. No direct public route exposes the namespace.
function mediaStore(namespace) {
  let item, loadedKey
  async function load(key) {
    if (loadedKey !== key) {
      item = await namespace.get(key, 'arrayBuffer')
      loadedKey = key
    }
    return item
  }
  return {
    async put(key, bytes) {
      await namespace.put(key, bytes)
      if (key === loadedKey) loadedKey = undefined
    },
    async head(key) {
      const data = await load(key)
      return data === null ? null : { size: data.byteLength }
    },
    async get(key, options) {
      const data = await load(key)
      if (data === null) return null
      const range = options?.range
      return { body: range ? new Uint8Array(data, range.offset, range.length) : data }
    },
    async delete(key) {
      await namespace.delete(key)
      if (key === loadedKey) loadedKey = undefined
    }
  }
}
