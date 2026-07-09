import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ProductRepositoryAdapter } from '../../infrastructure/persistence/product.repository.adapter.js';
import { CreateProductUseCase } from '../../application/usecases/create-product.usecase.js';
import { UpdateProductUseCase } from '../../application/usecases/update-product.usecase.js';
import { DeleteProductUseCase } from '../../application/usecases/delete-product.usecase.js';
import { GetProductUseCase } from '../../application/usecases/get-product.usecase.js';
import { ListProductsUseCase } from '../../application/usecases/list-products.usecase.js';
import { CreateCategoryUseCase } from '../../application/usecases/create-category.usecase.js';
import { UpdateCategoryUseCase } from '../../application/usecases/update-category.usecase.js';
import { DeleteCategoryUseCase } from '../../application/usecases/delete-category.usecase.js';
import { ListCategoriesUseCase } from '../../application/usecases/list-categories.usecase.js';
import { ApiResponse } from '../../../../core/http/response.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { requirePermission } from '../../../../core/http/auth.middleware.js';

export async function productRoutes(fastify: FastifyInstance) {
  const productRepo = new ProductRepositoryAdapter();

  const createProductUseCase = new CreateProductUseCase(productRepo, new UUIDGenerator());
  const updateProductUseCase = new UpdateProductUseCase(productRepo);
  const deleteProductUseCase = new DeleteProductUseCase(productRepo);
  const getProductUseCase = new GetProductUseCase(productRepo);
  const listProductsUseCase = new ListProductsUseCase(productRepo);

  const createCategoryUseCase = new CreateCategoryUseCase(productRepo);
  const updateCategoryUseCase = new UpdateCategoryUseCase(productRepo);
  const deleteCategoryUseCase = new DeleteCategoryUseCase(productRepo);
  const listCategoriesUseCase = new ListCategoriesUseCase(productRepo);

  // Helper to extract meta
  const getMeta = (request: unknown) => {
    const reqObj = request as Record<string, unknown>;
    return {
      requestId: (reqObj.requestId as string) || 'unknown',
      correlationId: (reqObj.correlationId as string) || 'unknown',
      timestamp: new Date().toISOString(),
    };
  };

  // --- CATEGORIES ---

  const CreateCategorySchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(255).optional(),
    parentId: z.string().uuid().optional(),
  });

  fastify.post(
    '/categories',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const body = CreateCategorySchema.parse(request.body);
      const result = await createCategoryUseCase.execute(body);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('CREATE_CATEGORY_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(201).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/categories',
    { preHandler: requirePermission('product.read') },
    async (request, reply) => {
      const result = await listCategoriesUseCase.execute();
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  const UpdateCategorySchema = z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(255).optional(),
    parentId: z.string().uuid().optional(),
  });

  fastify.patch(
    '/categories/:id',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = UpdateCategorySchema.parse(request.body);
      const result = await updateCategoryUseCase.execute({ id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('UPDATE_CATEGORY_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/categories/:id',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteCategoryUseCase.execute(id);
      if (!result.isSuccess()) {
        const code =
          result.getType() === 'CONFLICT' ? 409 : result.getType() === 'NOT_FOUND' ? 404 : 400;
        return reply
          .status(code)
          .send(
            ApiResponse.error('DELETE_CATEGORY_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(204).send();
    }
  );

  // --- PRODUCTS ---

  const CreateProductSchema = z.object({
    categoryId: z.string().uuid(),
    sku: z.string().min(3).max(50),
    name: z.string().min(1).max(150),
    uom: z.string().default('EACH'),
    unitVolume: z.number().positive(),
    unitWeight: z.number().positive(),
  });

  fastify.post(
    '/products',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const body = CreateProductSchema.parse(request.body);
      const result = await createProductUseCase.execute(body);
      if (!result.isSuccess()) {
        const code =
          result.getType() === 'CONFLICT' ? 409 : result.getType() === 'NOT_FOUND' ? 404 : 400;
        return reply
          .status(code)
          .send(
            ApiResponse.error('CREATE_PRODUCT_FAILED', result.getError().message, getMeta(request))
          );
      }
      const val = result.getValue();
      const responseData = {
        ...val,
        barcode: `BARCODE-${val.sku}`,
        qrCode: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=sku-${val.sku.toLowerCase()}`,
      };
      return reply.status(201).send(ApiResponse.success(responseData, getMeta(request)));
    }
  );

  const ListProductsQuerySchema = z.object({
    search: z.string().optional(),
    categoryId: z.string().uuid().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    cursor: z.string().optional(),
    sortBy: z.string().optional(),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
    paginationType: z.enum(['offset', 'cursor']).default('offset'),
  });

  fastify.get(
    '/products',
    { preHandler: requirePermission('product.read') },
    async (request, reply) => {
      const query = ListProductsQuerySchema.parse(request.query);
      const result = await listProductsUseCase.execute(query);
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.get(
    '/products/:idOrSku',
    { preHandler: requirePermission('product.read') },
    async (request, reply) => {
      const { idOrSku } = request.params as { idOrSku: string };
      const result = await getProductUseCase.execute(idOrSku);
      if (!result.isSuccess()) {
        return reply
          .status(404)
          .send(
            ApiResponse.error('PRODUCT_NOT_FOUND', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  const UpdateProductSchema = z.object({
    categoryId: z.string().uuid().optional(),
    name: z.string().min(1).max(150).optional(),
    uom: z.string().optional(),
    unitVolume: z.number().positive().optional(),
    unitWeight: z.number().positive().optional(),
  });

  fastify.patch(
    '/products/:id',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = UpdateProductSchema.parse(request.body);
      const result = await updateProductUseCase.execute({ id, ...body });
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('UPDATE_PRODUCT_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(200).send(ApiResponse.success(result.getValue(), getMeta(request)));
    }
  );

  fastify.delete(
    '/products/:id',
    { preHandler: requirePermission('product.write') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const result = await deleteProductUseCase.execute(id);
      if (!result.isSuccess()) {
        return reply
          .status(result.getType() === 'NOT_FOUND' ? 404 : 400)
          .send(
            ApiResponse.error('DELETE_PRODUCT_FAILED', result.getError().message, getMeta(request))
          );
      }
      return reply.status(204).send();
    }
  );
}
