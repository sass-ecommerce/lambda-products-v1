const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/** Acepta el dominio con o sin esquema: "xxx.cloudfront.net" o "https://xxx.cloudfront.net/". */
const toBaseUrl = (domain: string): string =>
  (/^https?:\/\//i.test(domain) ? domain : `https://${domain}`).replace(/\/+$/, '');

/**
 * Variables de entorno. Cada función recibe solo las que usa (Terraform), por
 * eso se leen al acceder y no al importar el módulo.
 */
export const config = {
  region: process.env.REGION ?? process.env.AWS_REGION ?? 'us-east-1',
  /** ctv-tbl-products-write-<env>. */
  get productsTable(): string {
    return requireEnv('DYNAMODB_TABLE_PRODUCTS_WRITE');
  },
  /** ctv-tbl-products-read-<env> (la llena lambda-event-rule-v1; solo lectura, para /store). */
  get productsReadTable(): string {
    return requireEnv('DYNAMODB_TABLE_PRODUCTS_READ');
  },
  /** ctv-tbl-categories-write-<env> (de lambda-categories-v1; solo lectura). */
  get categoriesTable(): string {
    return requireEnv('DYNAMODB_TABLE_CATEGORIES_WRITE');
  },
  /** CDN de los archivos subidos (url de las imágenes). */
  get cloudfrontBaseUrl(): string {
    return toBaseUrl(requireEnv('CLOUDFRONT_DOMAIN'));
  },
  /** Solo en local (serverless-offline): en AWS el token lo valida lambda-authorizer-v1. */
  get cognitoUserPoolId(): string {
    return requireEnv('COGNITO_USER_POOL_ID');
  },
  get cognitoClientId(): string {
    return requireEnv('COGNITO_CLIENT_ID');
  },
  /** Bus de EventBridge (stream-products). */
  get eventBusArn(): string {
    return requireEnv('EVENT_BUS_ARN');
  },
};
