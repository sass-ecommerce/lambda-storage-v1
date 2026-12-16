# lambda-storage-v1

Lambda `http-storage` de Chapa Tu Venta: URLs firmadas para subir imágenes a S3 y URLs públicas de CloudFront. Reemplaza el módulo `storage` del backend Nest con el mismo contrato.

| Ruta | Auth |
| --- | --- |
| `POST /storage/presigned-upload` | Bearer access token de Cognito |
| `GET /storage/presigned-view?key=` | Pública |

## Desarrollo

```bash
npm ci
npm test
# Local (puerto 3007): exportar S3_BUCKET_NAME, CLOUDFRONT_DOMAIN,
# COGNITO_USER_POOL_ID y COGNITO_CLIENT_ID (ver config/dev.yml)
npm run dev
```

## Despliegue

Con Terraform desde GitHub Actions (`.github/workflows/terraform.yml`): `develop` → dev, `staging` → staging, `main` → prod. La URL del API queda en el output `api_storage_base_url`.
