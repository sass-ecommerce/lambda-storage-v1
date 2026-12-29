# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Lambda `http-storage`: migración a serverless del módulo `storage` de `backend-chapa-tu-venta` (Nest). Mismo contrato que `/api/storage`:

| Ruta | Auth | Respuesta |
| --- | --- | --- |
| `POST /storage/presigned-upload` | `Authorization: Bearer <accessToken>` de Cognito | `{ code: 200, message, data: { uploadUrl, key } }` |
| `GET /storage/presigned-view?key=` | Pública | `{ code: 200, message, data: { viewUrl } }` |

En la API única (`ctv-infrastructure-api-01`) la subida es `POST /admin/storage/presigned-upload`; la Lambda acepta la ruta con y sin `/admin`.

Una sola Lambda con router (`src/http-storage/http-storage.controller.ts`) detrás de un API Gateway REST definido en OpenAPI (`terraform/api-gateway.yaml`).

## Reglas

- **Contrato idéntico a Nest:** envoltura `{ code, message, data }` / `{ code, message, errors }`, mensajes de validación de class-validator (`storage.schemas.ts`) y códigos de negocio (`storage.errors.ts`). Los clientes cambian solo la URL base.
- **Keys de S3 idénticas a `s3.service.ts` de Nest:** `{tenantId}/{folder}/{id}/...`. `lambda-products-v1`, `lambda-collections-v1` y `lambda-tenants-v1` validan ese formato al guardar una imagen.
- **El token lo valida la Lambda authorizer compartida (`lambda-authorizer-v1`)**, no esta Lambda. API Gateway la invoca en las rutas con `security: LambdaAuthorizer` y deja `{ sub, userId, tenantId }` en `event.requestContext.authorizer` (los opcionales llegan como `''`). `authenticated-user.ts` los lee; una ruta protegida sin ese contexto responde 401.
- **Solo en local** (serverless-offline, `IS_OFFLINE=true`) no hay authorizer: `local-token.verifier.ts` valida el Bearer token con las mismas reglas (`aws-jwt-verify`, token_use=access y client_id). Por eso `COGNITO_USER_POOL_ID`/`COGNITO_CLIENT_ID` solo existen en `config/dev.yml`, no en la Lambda desplegada.
- Rechazos del authorizer: gateway responses `UNAUTHORIZED` (401, mismo cuerpo que Nest) y `ACCESS_DENIED` (403) en `api-gateway.yaml`.
- El AWS SDK se empaqueta en el zip (`esbuild.config.js` no lo marca como external).

## Comandos

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (a `.build/http-storage/`) y `npm run package` (a `http-storage.zip`, que sube Terraform). `npm run dev` levanta serverless-offline en el puerto 3007 con las variables de `config/dev.yml`.

## Infraestructura

- `terraform/`: Lambda (módulo `ctv-infraestructura-aws/modules/lambda`), API Gateway REST y permisos (incluido el de invocar el authorizer). Lee de SSM el rol, el ARN del authorizer (`/<env>/ctv/lambda/authorizer-arn`), el ARN del bucket de productos y el dominio de CloudFront. **`lambda-authorizer-v1` debe estar desplegado antes** en el mismo ambiente.
- La URL firmada usa las credenciales del rol compartido `ctv-lambda-role-<env>`. Ese rol solo tiene `s3:GetObject`/`s3:PutObject` en los buckets que lista `lambda_s3_bucket_arns` en `ctv-infraestructura-aws/infra/main.tf` (hoy `ctv-bucket-products-<env>-01`). Un bucket nuevo se agrega ahí; si falta, el PUT del cliente a S3 responde 403.
- State: `ctv-terraform-state-<env>`, key `lambdas/storage/<env>/terraform.tfstate`. El workflow despliega `develop` → dev, `staging` → staging, `main` → prod.
