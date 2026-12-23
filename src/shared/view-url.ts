import { config } from './config';

/** URL pública del archivo en CloudFront (igual que buildViewUrl de lambda-storage-v1). */
export const buildViewUrl = (key: string): string => {
  const path = key.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${config.cloudfrontBaseUrl}/${path}`;
};
