# PATCH /products/*: cambia campos e imágenes

locals {
  function_name                 = "${var.project}-lambda-update-product-${var.stage}-01"
  dynamodb_table_products_write = "${var.project}-tbl-products-write-${var.stage}"
  # De lambda-categories-v1: solo lectura (validar la categoría y armar su cadena).
  dynamodb_table_categories_write = "${var.project}-tbl-categories-write-${var.stage}"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.handler"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../update-product.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../update-product.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  environment_variables = {
    STAGE                           = var.stage
    REGION                          = var.aws_region
    DYNAMODB_TABLE_PRODUCTS_WRITE   = local.dynamodb_table_products_write
    DYNAMODB_TABLE_CATEGORIES_WRITE = local.dynamodb_table_categories_write
    CLOUDFRONT_DOMAIN               = var.cloudfront_domain
  }

  # Solo su método y su ruta de la API pueden invocarla.
  permissions = {
    allow_api_gateway = {
      action     = "lambda:InvokeFunction"
      principal  = "apigateway.amazonaws.com"
      source_arn = "${var.api_execution_arn}/*/PATCH/products/*"
    }
  }

  tags = var.tags
}
