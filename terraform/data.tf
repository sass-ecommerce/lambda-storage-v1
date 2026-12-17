# Parámetros publicados por ctv-infraestructura-aws (module "secrets").

data "aws_ssm_parameter" "lambda_role_arn" {
  name = "/${local.stage}/${local.project}/iam/lambda-role-arn"
}

# Publicado por lambda-authorizer-v1: se despliega antes que este repo.
data "aws_ssm_parameter" "authorizer_arn" {
  name = "/${local.stage}/${local.project}/lambda/authorizer-arn"
}

data "aws_ssm_parameter" "products_bucket_arn" {
  name = "/${local.stage}/${local.project}/s3/products-bucket-arn"
}

data "aws_ssm_parameter" "products_cdn_domain" {
  name = "/${local.stage}/${local.project}/cdn/products-domain-name"
}
