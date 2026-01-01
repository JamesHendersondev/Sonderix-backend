import geoip from 'geoip-lite';

const getCountryFromIp = (ip: string): string => {
  try {
    if (
      ip === '::1' ||
      ip === '127.0.0.1' ||
      ip.startsWith('192.168.') ||
      ip.startsWith('10.')
    ) {
      return 'Unknown';
    }

    const geo = geoip.lookup(ip);

    if (geo && geo.country) {
      return geo.country;
    }

    return 'Unknown';
  } catch (error) {
    console.error('Error looking up IP:', error);
    return 'Unknown';
  }
};

export default getCountryFromIp;
