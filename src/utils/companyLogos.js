export const COMPANY_LOGOS = {
  infosys: { name: 'Infosys', logo: '/logos/infosys.png', height: 24 },
  tcs: { name: 'TCS', logo: '/logos/tcs.png', height: 26 },
  wipro: { name: 'Wipro', logo: '/logos/wipro.png', height: 32 },
  accenture: { name: 'Accenture', logo: '/logos/accenture.png', height: 22 },
  cognizant: { name: 'Cognizant', logo: '/logos/cognizant.png', height: 20 },
  flipkart: { name: 'Flipkart', logo: '/logos/flipkart.png', height: 24 },
  amazon: { name: 'Amazon', logo: '/logos/amazon.png', height: 24 },
  myntra: { name: 'Myntra', logo: '/logos/myntra.png', height: 24 },
  swiggy: { name: 'Swiggy', logo: '/logos/swiggy.png', height: 24 },
  uber: { name: 'Uber', logo: '/logos/uber.png', height: 20 },
  zoho: { name: 'Zoho', logo: '/logos/zoho.png', height: 28 },
  phonepe: { name: 'PhonePe', logo: '/logos/phonepe.png', height: 24 },
  bigbasket: { name: 'BigBasket', logo: '/logos/bigbasket.png', height: 22, rounded: true },
};

const svgToDataUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

export const CUSTOM_COMPANY_LOGOS = {
  'test corp': {
    name: 'Test Corp',
    logo: svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none"><defs><linearGradient id="tc" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#6366F1"/><stop offset="1" stop-color="#4338CA"/></linearGradient></defs><rect width="36" height="36" rx="10" fill="url(#tc)"/><path d="M18 8L27 13V23L18 28L9 23V13L18 8Z" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M18 18L27 13M18 18V28M18 18L9 13" stroke="#C7D2FE" stroke-width="1.8" stroke-linecap="round"/></svg>`
    ),
    height: 26,
    rounded: true,
  },
  apex: {
    name: 'Apex Product-Based 1',
    logo: svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none"><defs><linearGradient id="ap" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#0EA5E9"/><stop offset="1" stop-color="#0369A1"/></linearGradient></defs><rect width="36" height="36" rx="10" fill="url(#ap)"/><path d="M18 8L28 26H22.5L18 17.5L13.5 26H8L18 8Z" fill="#fff"/><circle cx="18" cy="23.5" r="2.2" fill="#BAE6FD"/></svg>`
    ),
    height: 26,
    rounded: true,
  },
  nova: {
    name: 'Nova FinTech 2',
    logo: svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none"><defs><linearGradient id="nf" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#10B981"/><stop offset="1" stop-color="#047857"/></linearGradient></defs><rect width="36" height="36" rx="10" fill="url(#nf)"/><path d="M18 7L20.8 15.2L29 18L20.8 20.8L18 29L15.2 20.8L7 18L15.2 15.2L18 7Z" fill="#fff"/><circle cx="18" cy="18" r="2.5" fill="#047857"/></svg>`
    ),
    height: 26,
    rounded: true,
  },
  cloud: {
    name: 'Cloud EdTech 3',
    logo: svgToDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none"><defs><linearGradient id="ce" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#8B5CF6"/><stop offset="1" stop-color="#6D28D9"/></linearGradient></defs><rect width="36" height="36" rx="10" fill="url(#ce)"/><path d="M12.5 24.5H24C26.2 24.5 28 22.7 28 20.5C28 18.5 26.5 16.8 24.6 16.5C23.9 13.4 21.2 11 17.9 11C14.1 11 11 14.1 11 17.9C11 18.2 11 18.4 11.1 18.7C9.3 19.3 8 20.9 8 22.8C8 23.8 8.8 24.5 9.8 24.5H12.5Z" fill="#fff"/></svg>`
    ),
    height: 26,
    rounded: true,
  },
};

export const ECOSYSTEM_PARTNERS = Object.values(COMPANY_LOGOS);

export function getCompanyLogo(nameOrId = '') {
  const lower = String(nameOrId || '').toLowerCase();
  if (!lower) return null;
  const key = Object.keys(COMPANY_LOGOS).find((k) => lower.includes(k));
  if (key) return COMPANY_LOGOS[key];
  const customKey = Object.keys(CUSTOM_COMPANY_LOGOS).find((k) => lower.includes(k));
  return customKey ? CUSTOM_COMPANY_LOGOS[customKey] : null;
}
