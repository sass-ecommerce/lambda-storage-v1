locals {
  # arn:aws:s3:::<bucket> → <bucket>
  products_bucket_name = element(split(":::", data.aws_ssm_parameter.products_bucket_arn.value), 1)
}

module "http_storage" {
  source = "./http-storage"

  project               = local.project
  role_arn              = data.aws_ssm_parameter.lambda_role_arn.value
  stage                 = local.stage
  aws_region            = var.aws_region
  s3_bucket_name        = local.products_bucket_name
  cloudfront_domain     = data.aws_ssm_parameter.products_cdn_domain.value
  cognito_user_pool_id  = data.aws_ssm_parameter.cognito_user_pool_id.value
  cognito_app_client_id = data.aws_ssm_parameter.cognito_app_client_id.value
  tags                  = local.tags
}
