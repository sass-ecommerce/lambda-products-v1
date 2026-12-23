# lambda-products-v1

Productos de la tienda (app de vendedores) en AWS Lambda + API Gateway + DynamoDB. Reemplaza el módulo `products` del backend Nest.

- Una Lambda por endpoint (`src/functions/`), con Terraform por función (`terraform/`).
- Escritura en `ctv-tbl-products-write-<env>`; el stream publica `product.*` en EventBridge para la tienda pública.
- `npm ci && npm test` para correr los tests; `npm run dev` para levantarlo en local.

Detalle del diseño y de la infraestructura: [CLAUDE.md](CLAUDE.md).
