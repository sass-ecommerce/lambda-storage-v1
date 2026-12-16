# Parámetros publicados por ctv-infraestructura-aws (module "secrets").

data "aws_ssm_parameter" "lambda_role_arn" {
  name = "/${local.stage}/${local.project}/iam/lambda-role-arn"
}

data "aws_ssm_parameter" "cognito_user_pool_id" {
  name = "/${local.stage}/${local.project}/cognito/user-pool-id"
}

data "aws_ssm_parameter" "cognito_app_client_id" {
  name = "/${local.stage}/${local.project}/cognito/app-client-id"
}

data "aws_ssm_parameter" "products_bucket_arn" {
  name = "/${local.stage}/${local.project}/s3/products-bucket-arn"
}

data "aws_ssm_parameter" "products_cdn_domain" {
  name = "/${local.stage}/${local.project}/cdn/products-domain-name"
}
