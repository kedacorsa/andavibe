import type { favoriteParamsSchema, listQuerySchema, visitParamsSchema } from '@andavibe/shared';
import type { RequestHandler, Response } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { AppError } from '../../lib/errors';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import {
  favoriteState,
  listFavorites,
  listVisits,
  markVisited,
  saveFavorite,
  unmarkVisited,
  unsaveFavorite,
  visitState,
} from './saved.service';

/** The city and the signed-in user of the request. */
function whoOf(res: Response) {
  const current = res.locals.session;
  if (!current) throw new AppError('unauthenticated');
  return { tenant: tenantOf(res), userId: current.user.id };
}

export function createSavedController(deps: AppDeps) {
  const favorites: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof listQuerySchema>(res, 'query');
    res.json(await listFavorites(deps, whoOf(res), query));
  };

  const favorite: RequestHandler = async (_req, res) => {
    const params = inputOf<typeof favoriteParamsSchema>(res, 'params');
    sendData(res, await favoriteState(deps, whoOf(res), params));
  };

  const save: RequestHandler = async (_req, res) => {
    await saveFavorite(deps, whoOf(res), inputOf<typeof favoriteParamsSchema>(res, 'params'));
    res.status(204).end();
  };

  const unsave: RequestHandler = async (_req, res) => {
    await unsaveFavorite(deps, whoOf(res), inputOf<typeof favoriteParamsSchema>(res, 'params'));
    res.status(204).end();
  };

  const visitsList: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof listQuerySchema>(res, 'query');
    res.json(await listVisits(deps, whoOf(res), query));
  };

  const visit: RequestHandler = async (_req, res) => {
    const { placeId } = inputOf<typeof visitParamsSchema>(res, 'params');
    sendData(res, await visitState(deps, whoOf(res), placeId));
  };

  const markVisit: RequestHandler = async (_req, res) => {
    const { placeId } = inputOf<typeof visitParamsSchema>(res, 'params');
    await markVisited(deps, whoOf(res), placeId);
    res.status(204).end();
  };

  const unmarkVisit: RequestHandler = async (_req, res) => {
    const { placeId } = inputOf<typeof visitParamsSchema>(res, 'params');
    await unmarkVisited(deps, whoOf(res), placeId);
    res.status(204).end();
  };

  return { favorites, favorite, save, unsave, visitsList, visit, markVisit, unmarkVisit };
}
