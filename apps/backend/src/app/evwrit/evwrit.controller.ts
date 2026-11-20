import {
  BadGatewayException, Controller, Get, Inject, Logger, NotFoundException, Param, ParseIntPipe, Res, StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import client from '../data-sources/default';
import { loadPapyrus } from '../shared/papyrus';

const MEDIA_URL = 'https://media.evwrit.ugent.be/image.php';
const DEFAULT_PUBLIC_URL = 'https://qas.data.evwrit.ugent.be';

/**
 * EVWRIT-specific endpoints next to the crouton API (prefix `evwrit/`, so they never collide with
 * crouton's `/:resource/:id/:child` routes). Read-only.
 */
@Controller('evwrit')
export class EvwritController {
  private readonly log = new Logger('EvwritController');

  // explicit token: the dev server runs through tsx (esbuild), which emits no decorator metadata
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  /** Frontend settings that come from the environment. */
  @Get('config')
  getConfig() {
    const base = (this.config.get<string>('EVWRIT_PUBLIC_URL') || DEFAULT_PUBLIC_URL).replace(/\/+$/, '');
    return { publicTextUrl: `${base}/text/{id}` };
  }

  /** Text dimensions + its images with measurements (papyrus view). */
  @Get('papyrus/:textId')
  async papyrus(@Param('textId', ParseIntPipe) textId: number) {
    const p = await loadPapyrus(client, textId);
    if (!p.text) throw new NotFoundException(`Text ${textId} not found`);
    return p;
  }

  /**
   * Image proxy: looks the filename up by image id (no user-supplied filenames) and streams it from the
   * EVWRIT media server. The media secret stays on the server (never logged, never sent to the browser).
   */
  @Get('media/image/:imageId')
  async image(
    @Param('imageId', ParseIntPipe) imageId: number,
    @Res({ passthrough: true }) res: { setHeader: (k: string, v: string) => void },
  ): Promise<StreamableFile> {
    const [row] = await client.$queryRaw<{ filename: string }[]>`SELECT filename FROM image WHERE image_id = ${imageId}`;
    if (!row) throw new NotFoundException(`Image ${imageId} not found`);
    const secret = this.config.get<string>('EVWRIT_MEDIA_SECRET');
    if (!secret) throw new BadGatewayException('Media server not configured (EVWRIT_MEDIA_SECRET missing)');
    let upstream: Response;
    try {
      upstream = await fetch(`${MEDIA_URL}?secret=${encodeURIComponent(secret)}&filename=${encodeURIComponent(row.filename)}`);
    } catch {
      this.log.warn(`media fetch failed for image ${imageId}`);
      throw new BadGatewayException('Media server unreachable');
    }
    const type = upstream.headers.get('content-type') ?? '';
    if (!upstream.ok || !type.startsWith('image/')) {
      this.log.warn(`media server answered ${upstream.status} (${type}) for image ${imageId}`);
      throw new BadGatewayException(`Image ${imageId} not available from the media server`);
    }
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('ETag', `"img-${imageId}-${row.filename.length}"`);
    return new StreamableFile(Buffer.from(await upstream.arrayBuffer()), { type });
  }
}
