variable "project" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "role_arn" {
  type = string
}

variable "stage" {
  type = string
}

variable "api_execution_arn" {
  type        = string
  description = "execution_arn de ctv-api-products-<env>"
}

variable "cloudfront_domain" {
  type        = string
  description = "Dominio de CloudFront de los archivos subidos (url de las imágenes)"
}

variable "tags" {
  type    = map(string)
  default = {}
}
