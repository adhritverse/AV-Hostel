import { Router } from 'express';
import { validate } from '../../../middleware/validate';
import { CityController } from '../controllers/city.controller';
import { cityQuerySchema } from '../validation/city.validation';

export const cityPublicRouter = Router();

// Public / Authenticated city listing for form dropdowns
cityPublicRouter.get(
  '/',
  validate({ query: cityQuerySchema }),
  CityController.listActiveCities
);
