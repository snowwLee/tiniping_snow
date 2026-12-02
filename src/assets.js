// JSON paths stay relative to public; Vite supplies the hosting subdirectory.
export function imageUrl(path) {
  return import.meta.env.BASE_URL + path.replace(/^\//, '');
}
