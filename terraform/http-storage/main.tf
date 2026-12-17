locals {
  function_name = "${var.project}-lambda-http-storage-${var.stage}-01"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.httpStorage"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../http-storage.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../http-storage.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  # La URL firmada usa las credenciales del rol compartido: necesita
  # s3:PutObject sobre el bucket, que se concede en local.lambda_s3_bucket_arns
  # de ctv-infraestructura-aws/infra/main.tf.
  environment_variables = {
    STAGE                    = var.stage
    REGION                   = var.aws_region
    S3_BUCKET_NAME           = var.s3_bucket_name
    S3_UPLOAD_URL_EXPIRES_IN = "900"
    CLOUDFRONT_DOMAIN        = var.cloudfront_domain
  }

  tags = var.tags
}
