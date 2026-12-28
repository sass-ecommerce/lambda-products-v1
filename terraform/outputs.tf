output "api_products_base_url" {
  description = "URL base del API de products (<base>/products/...)"
  value       = aws_api_gateway_stage.this.invoke_url
}

output "lambda_names" {
  description = "Lambdas del repositorio"
  value = [
    module.create_product.lambda_name,
    module.list_products.lambda_name,
    module.get_product.lambda_name,
    module.update_product.lambda_name,
    module.delete_product.lambda_name,
    module.stream_products.lambda_name,
    module.list_store_products.lambda_name,
    module.get_store_product.lambda_name,
  ]
}
