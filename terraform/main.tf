# Una carpeta por Lambda (igual que lambda-tenants-v1), cada una con el módulo
# compartido ctv-infraestructura-aws/modules/lambda y el rol compartido.
# Añadir un endpoint: carpeta en src/functions/ y en terraform/, su module aquí
# y su ruta en api-gateway.yaml.

module "create_product" {
  source = "./create-product"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "list_products" {
  source = "./list-products"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "get_product" {
  source = "./get-product"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "update_product" {
  source = "./update-product"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  cloudfront_domain = data.aws_ssm_parameter.cdn_domain.value
  tags              = local.tags
}

module "delete_product" {
  source = "./delete-product"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "stream_products" {
  source = "./stream-products"

  project    = local.project
  role_arn   = data.aws_ssm_parameter.lambda_role_arn.value
  stage      = local.stage
  aws_region = var.aws_region
  tags       = local.tags
}

module "list_store_products" {
  source = "./list-store-products"

  project    = local.project
  role_arn   = data.aws_ssm_parameter.lambda_role_arn.value
  stage      = local.stage
  aws_region = var.aws_region
  tags       = local.tags
}

module "get_store_product" {
  source = "./get-store-product"

  project    = local.project
  role_arn   = data.aws_ssm_parameter.lambda_role_arn.value
  stage      = local.stage
  aws_region = var.aws_region
  tags       = local.tags
}
