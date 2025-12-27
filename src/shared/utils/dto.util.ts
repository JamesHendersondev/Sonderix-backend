const firstOrPrimitive = (
  val: unknown,
  type: 'string' | 'number' = 'string'
): unknown => {
  if (Array.isArray(val)) val = val[0];

  if (val == null || (type === 'string' && val === '')) return undefined;

  if (type === 'string') {
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean' ||
      typeof val === 'bigint' ||
      typeof val === 'symbol'
    ) {
      return String(val);
    }
    return undefined;
  }

  return val;
};

export { firstOrPrimitive };
