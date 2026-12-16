# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Lambda `http-storage`: migración a serverless del módulo `storage` de `backend-chapa-tu-venta` (Nest). Mismo contrato que `/api/storage`:

| Ruta | Auth | Respuesta |
| --- | --- | --- |
| `POST /storage/presigned-upload` | `Authorization: Bearer <accessToken>` de Cognito | `{ code: 200, message, data: { uploadUrl, key } }` |
| `GET /storage/presigned-view?key=` | Pública | `{ code: 200, message, data: { viewUrl } }` |

Una sola Lambda con router (`src/http-storage/http-storage.controller.ts`) detrás de un API Gateway REST definido en OpenAPI (`terraform/api-gateway.yaml`).

## Reglas

- **Contrato idéntico a Nest:** envoltura `{ code, message, data }` / `{ code, message, errors }`, mensajes de validación de class-validator (`storage.schemas.ts`) y códigos de negocio (`storage.errors.ts`). Los clientes cambian solo la URL base.
- **Keys de S3 idénticas a `s3.service.ts` de Nest:** `{tenantId}/{folder}/{id}/...`. El backend y las Lambdas de lectura de `lambda-users-products-v1` dependen de ese formato.
- El token se valida en la Lambda con `aws-jwt-verify` (token_use=access y client_id), igual que `CognitoJwtStrategy`. El `tenantId` sale del claim que agrega el trigger pre-token.
- El AWS SDK se empaqueta en el zip (`esbuild.config.js` no lo marca como external).

## Comandos

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (a `.build/http-storage/`) y `npm run package` (a `http-storage.zip`, que sube Terraform). `npm run dev` levanta serverless-offline en el puerto 3007 con las variables de `config/dev.yml`.

## Infraestructura

- `terraform/`: Lambda (módulo `ctv-infraestructura-aws/modules/lambda`), API Gateway REST y permisos. Lee de SSM el rol, el user pool, el app client, el ARN del bucket de productos y el dominio de CloudFront.
- El rol compartido de Lambdas ya permite `s3:PutObject` en `ctv-*-<env>/*`.
- State: `ctv-terraform-state-<env>`, key `lambdas/storage/<env>/terraform.tfstate`. El workflow despliega `develop` → dev, `staging` → staging, `main` → prod.
