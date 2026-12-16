output "http_storage_lambda_name" {
  description = "Nombre de la Lambda http-storage"
  value       = module.http_storage.lambda_name
}

output "api_storage_base_url" {
  description = "URL base del API de storage (los clientes llaman a <base>/storage/presigned-upload, etc.)"
  value       = aws_api_gateway_stage.this.invoke_url
}
