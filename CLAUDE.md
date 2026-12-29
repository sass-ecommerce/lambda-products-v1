# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Migración a serverless del módulo `products` de `backend-chapa-tu-venta` (Nest), con escritura en **DynamoDB** (sin espejo en Postgres). Sigue `../LAMBDA-ARCHITECTURE.md`: **una Lambda por endpoint** con hexagonal ligera. Mismo contrato que `/api/products` (app de vendedores):

| Función (`src/functions/`) | Ruta | Respuesta |
| --- | --- | --- |
| `create-product` | `POST /products` | 201, `{ id }`; body `CreateProductDto` (`categoryId`, `name`, `basePrice`, `description?`, `isActive?`, `attributes?`) |
| `list-products` | `GET /products` | 200, `{ products, meta: { total, page, limit, totalPages } }`; query `categoryId`, `name`, `isActive`, `page`, `limit`, `order` |
| `get-product` | `GET /products/{id}` | 200, el producto con `attributes`, `category`, `categories` (ancestros raíz → categoría) e `images` |
| `update-product` | `PATCH /products/{id}` | 200, `{ id }`; campos opcionales e `images` (lista final) |
| `delete-product` | `DELETE /products/{id}` | 200, `data: null` (borrado lógico) |
| `list-store-products` | `GET /store/products` (pública) | 200, `{ items, nextToken }`: solo activos; query `tenantId`, `limit` (1–100), `nextToken` |
| `get-store-product` | `GET /store/products/{id}` (pública) | 200, el producto; inactivo o borrado, 404 |
| `stream-products` | stream de la tabla | publica `product.created`, `product.updated`, `product.deleted` |

Errores de negocio (los de Nest): 10 producto no encontrado (404), 13 categoría no encontrada en la tienda (422), 14 imagen no encontrada (404), 15 key de imagen de otro producto (422), 18 lista de imágenes inválida (422). Nuevo: 19 usuario sin tienda (403).

**No se migran** las variantes ni sus imágenes (`/products/:id/variants…`, `/products/variants/…`) ni `GET /products/:id/images`: ni la app ni customer-web los usan y no había datos. `basePrice` sale como número (Nest lo devolvía como texto, `"39.90"`; la app acepta los dos).

**Tienda pública** (`*store*`, la usa customer-web): sin token, así que nunca debe exponer datos internos. Responde una lista cerrada de campos (`models/store-product.ts`) y oculta los productos inactivos y borrados. Lee `ctv-tbl-products-read-<env>`, que llena `event-rule-products` (`lambda-event-rule-v1`); el ítem guardado está en `test/data/store-products.reader.test.ts`, igual que en el contrato de ese repo. La ruta y su permiso de invocación están en `ctv-infrastructure-api-01`, no aquí.

## Estructura

```
src/
├── functions/<verbo>-<recurso>/   1 carpeta = 1 Lambda (index.ts → export { handler }, handler.ts, schema.ts)
├── data/
│   ├── products.table.ts           FORMATO DE LA TABLA (lambda-collections-v1 lo lee con su copia)
│   ├── products.repository.ts      interface ProductsRepository + DynamoDB (productsRepo)
│   ├── categories.table.ts         COPIA de solo lectura del formato de categories-write
│   ├── categories.reader.ts        categorías del tenant (categoriesReader)
│   └── product-events.publisher.ts EventBridge (source ctv.products)
├── models/                         tipos sin lógica (product, category, product-event)
└── shared/                         config, respuestas/errores HTTP, auth, validación, imágenes
```

- Una función no importa de otra; lo que usan 2 o más va a `shared/`.
- Las funciones no usan el SDK de AWS: todo pasa por `data/`.

## Diseño

- **Tabla** `ctv-tbl-products-write-<env>` (`tenantId` + `sk`): `PRODUCT#<uuid>` es el producto completo con sus **imágenes en el mismo ítem** (`id`, `s3Key`, `url`, `isPrimary`, `sortOrder`, fechas). Borrado lógico con `deletedAt`. `test/data/products.table.test.ts` fija el ítem.
- **Lecturas de otros módulos** (decisión de la fase 4): la categoría se valida y su cadena se arma leyendo **en solo lectura** `ctv-tbl-categories-write-<env>` (dueño: `lambda-categories-v1`), para tener los datos al día. Si cambia ese formato, se actualiza `data/categories.table.ts`. A su vez, `lambda-collections-v1` lee esta tabla con su propia copia de `products.table.ts`.
- **Listado**: una consulta trae todos los productos del tenant; se filtra (categoría, nombre que contiene el texto, estado), se ordena por `createdAt` y se pagina en memoria para conservar `total`/`page` de Nest. Sirve para catálogos de cientos o pocos miles de productos.
- **Respuestas**: `category` y `categories` se arman al responder desde categories-write (nombres al día; `null`/`[]` si la categoría se borró, como el `LEFT JOIN` de Nest). El ítem guarda también `category` (la cadena al crear o al cambiar de categoría) solo para los eventos.
- **PATCH**: escritura condicionada a que nadie haya cambiado el producto desde que se leyó (`updatedAt`); si cambió, vuelve a leer y reintenta (hasta 3 veces). Nest lo hacía con un lock de fila. Cada versión tiene un `updatedAt` mayor que la anterior (`shared/clock.ts`), porque la lectura pública ordena los eventos por esa fecha.
- **Imágenes** (`shared/product-images.ts`, como `replaceImages` de Nest): `images` es la lista final; cada entrada es una imagen existente (`id`) o un archivo recién subido (`s3Key`) directamente en `<tenantId>/products/<productId>/` (lo sube `lambda-storage-v1`). La primera es la portada. Una key ya registrada cuenta como esa imagen (reintentos sin duplicar). `url` = CloudFront + key.
- **Eventos**: `stream-products` lee solo los ítems `PRODUCT#` y publica el contrato de Nest (`product.created` ahora trae también `images`; `product.updated` es la foto completa y trae `category` solo si cambió la categoría). Lo consume `event-rule-products` (lambda-event-rule-v1), que guarda el producto si el evento es más nuevo; `lambda-collections-v1` escucha `product.deleted` para sacar el producto de sus colecciones. No cambiar el contrato sin actualizar los consumidores.
- **Auth**: `shared/authenticated-user.ts` lee `{ sub, userId, tenantId }` del authorizer; solo en local (`IS_OFFLINE`) valida el token con `local-token.verifier.ts`.

## Comandos

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (a `.build/<función>/`) y `npm run package` (`<función>.zip`). `npm run dev`: serverless-offline en el puerto 3011 contra las tablas de dev.

`npm run backfill -- --stage dev [--apply]`: carga inicial Postgres → tabla (mismos UUID, también los borrados con `deletedAt`, imágenes activas en el orden de Nest, cadena de categorías de la copia en Postgres). No pisa ítems existentes. Ejecutarla **después** de desplegar `stream-products` y los consumidores que escriben `products-read`: el stream empieza en `LATEST` y cada alta activa llena la tabla de lectura.

Tests: uno por función en `test/functions/<función>/` con `productsRepo` y `categoriesReader` reemplazados por mocks (`test/support/mocks.ts`). `test/data/` es el único que mira el formato de DynamoDB.

## Infraestructura

- **Una carpeta por Lambda** en `terraform/<función>/`, con el módulo compartido `sass-ecommerce/ctv-infraestructura-aws/modules/lambda` (en CI el workflow reescribe el `source` a la rama del ambiente). `terraform/main.tf` las instancia.
- Nombres: `ctv-lambda-<función>-<env>-01`. Handler `index.handler`.
- **Rol IAM compartido** `ctv-lambda-role-<env>`; sus permisos (tablas, stream, cola, bus) se definen en `ctv-infraestructura-aws/infra/main.tf`.
- Las rutas `/admin/products` están en la API única, `ctv-infrastructure-api-01` (`terraform/openapi/admin/products.yaml`): authorizer, contrato y permiso de invocación. Orden de despliegue: primero la Lambda, después su ruta.
- `stream-products`: event source mapping del stream (SSM `dynamodb/products-write-stream-arn`), filtro `sk` con prefijo `PRODUCT#`, lotes de 10, `ReportBatchItemFailures`, bisect, 10 reintentos o 1 hora, y cola de fallidos `ctv-sqs-products-stream-dlq-<env>` (SSM `sqs/products-stream-dlq-arn`).
- State: `ctv-terraform-state-<env>`, key `lambdas/products/<env>/terraform.tfstate`. `develop` → dev, `staging` → staging, `main` → prod.
