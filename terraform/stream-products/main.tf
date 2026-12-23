# Stream de ctv-tbl-products-write-<env> → EventBridge (product.*). Lo consume
# event-rule-products (lambda-users-products-v1) para la tabla de lectura.
# El rol compartido ya puede leer el stream, publicar en el bus y enviar a la
# cola de fallidos (ctv-infraestructura-aws/infra/main.tf).

data "aws_ssm_parameter" "products_write_stream_arn" {
  name = "/${var.stage}/${var.project}/dynamodb/products-write-stream-arn"
}

data "aws_ssm_parameter" "event_bus_arn" {
  name = "/${var.stage}/${var.project}/eventbridge/event-bus-arn"
}

data "aws_ssm_parameter" "products_stream_dlq_arn" {
  name = "/${var.stage}/${var.project}/sqs/products-stream-dlq-arn"
}

locals {
  function_name = "${var.project}-lambda-stream-products-${var.stage}-01"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.handler"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../stream-products.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../stream-products.zip")
  memory_size        = 256
  timeout            = 30
  log_retention_days = 14

  environment_variables = {
    STAGE         = var.stage
    REGION        = var.aws_region
    EVENT_BUS_ARN = data.aws_ssm_parameter.event_bus_arn.value
  }

  tags = var.tags
}

# Reintentos: ante un fallo, la Lambda devuelve el registro que falló
# (ReportBatchItemFailures) y se reintenta desde ahí, en orden. Si el lote
# sigue fallando se parte en dos (bisect) para aislar el registro. Agotados 10
# reintentos o 1 hora, el lote se descarta y sus datos (shard y rango de
# secuencia) van a la cola de fallidos para reconciliar.
resource "aws_lambda_event_source_mapping" "products_write_stream" {
  event_source_arn  = data.aws_ssm_parameter.products_write_stream_arn.value
  function_name     = module.lambda.function_arn
  starting_position = "LATEST"
  batch_size        = 10

  function_response_types        = ["ReportBatchItemFailures"]
  bisect_batch_on_function_error = true
  maximum_retry_attempts         = 10
  maximum_record_age_in_seconds  = 3600

  destination_config {
    on_failure {
      destination_arn = data.aws_ssm_parameter.products_stream_dlq_arn.value
    }
  }

  # Solo los productos (sk = PRODUCT#<uuid>).
  filter_criteria {
    filter {
      pattern = jsonencode({
        dynamodb = { Keys = { sk = { S = [{ prefix = "PRODUCT#" }] } } }
      })
    }
  }
}
