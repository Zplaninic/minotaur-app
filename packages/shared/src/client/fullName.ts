export type FullName = { name: string; surname: string };

// Splits "Marina Lapadatović" at the first space; everything after it is the
// surname, as double surnames are more common than double first names.
// A single word is not a full name.
export const splitFullName = (text: string): FullName | undefined => {
  const [name, ...rest] = text.trim().split(/\s+/);
  return name && rest.length > 0 ? { name, surname: rest.join(" ") } : undefined;
};
