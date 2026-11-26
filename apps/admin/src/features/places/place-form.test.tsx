import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { messages } from '../../lib/messages';
import { LocationField } from './location-field';
import { PhotoSources } from './photo-sources';
import { PhotosField } from './photos-field';
import { BasicFields, TextFields } from './place-fields';
import { emptyDraft, type PhotoDraft, type PlaceDraft } from './place-form-model';
import { PlacePreview } from './place-preview';
import { cannotPublishText, PublishBlocked, PublishPanel } from './publish-panel';

const t = messages.placeForm;
const noop = () => undefined;

function draftWith(change: (draft: PlaceDraft) => void): PlaceDraft {
  const draft = emptyDraft();
  change(draft);
  return draft;
}
const photo = (mediaId: string, extra: Partial<PhotoDraft> = {}): PhotoDraft => ({
  mediaId,
  publicId: `andavibe/cali/${mediaId}`,
  kind: 'photo',
  credit: 'Ana',
  isCover: false,
  ...extra,
});

describe('BasicFields', () => {
  it('offers the categories and zones of the city, with the chosen one selected', () => {
    const html = renderToStaticMarkup(
      <BasicFields
        kind="place"
        draft={draftWith((draft) => {
          draft.categoryId = 'c2';
        })}
        onChange={noop}
        categories={[
          { id: 'c1', name: 'Miradores' },
          { id: 'c2', name: 'Museos' },
        ]}
        zones={[{ id: 'z1', name: 'Oeste' }]}
      />,
    );

    expect(html).toContain('<option value="c1">Miradores</option>');
    expect(html).toContain('<option value="c2" selected="">Museos</option>');
    expect(html).toContain('<option value="z1">Oeste</option>');
    expect(html).toContain(t.isIconic);
  });
});

describe('TextFields', () => {
  it('puts Spanish and English side by side, field by field', () => {
    const html = renderToStaticMarkup(
      <TextFields
        kind="place"
        draft={draftWith((draft) => {
          draft.translations.es.summary = 'Un mirador';
        })}
        onChange={noop}
      />,
    );
    const order = ['es-name', 'en-name', 'es-summary', 'en-summary', 'es-whyGo', 'en-whyGo'].map(
      (name) => html.indexOf(`name="${name}"`),
    );

    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(html).toContain('id="field-translations-en-summary"');
    expect(html).toContain('lang="en"');
    expect(html).toMatch(/maxlength="160"/i);
    expect(html).toContain('Un mirador');
  });
});

describe('LocationField', () => {
  it('asks for typed coordinates when there is no map', () => {
    const html = renderToStaticMarkup(
      <LocationField draft={emptyDraft()} onChange={noop} map={null} />,
    );

    expect(html).toContain(t.noMap);
    expect(html).toContain('name="lat"');
    expect(html).toContain('name="lng"');
    expect(html).not.toContain('role="alert"');
  });

  it('shows the map when there is one, and flags half a location', () => {
    const html = renderToStaticMarkup(
      <LocationField
        draft={draftWith((draft) => {
          draft.lat = '3.43';
        })}
        onChange={noop}
        map={<div data-map="" />}
      />,
    );

    expect(html).toContain(t.locationHint);
    expect(html).toContain('data-map');
    expect(html).toContain(t.locationInvalid);
  });
});

describe('PhotosField', () => {
  it('waits for the first save before offering photos', () => {
    const html = renderToStaticMarkup(
      <PhotosField photos={[]} onChange={noop} sources={null} emptyText="Sin fotos" />,
    );

    expect(html).toContain(t.photosAfterSave);
  });

  it('shows the photos in order, marks the cover and limits the ends', () => {
    const html = renderToStaticMarkup(
      <PhotosField
        emptyText="Sin fotos"
        photos={[photo('first', { isCover: true }), photo('second', { kind: 'illustration' })]}
        onChange={noop}
        sources={<p>sources</p>}
      />,
    );

    expect(html.indexOf('first')).toBeLessThan(html.indexOf('second'));
    expect(html.match(new RegExp(`>${t.cover}<`, 'g'))).toHaveLength(1);
    expect(html.match(new RegExp(`>${t.makeCover}<`, 'g'))).toHaveLength(1);
    expect(html).toContain(t.kinds.illustration);
    expect(html.match(/<button[^>]* disabled=""/g)).toHaveLength(2);
    expect(html).toContain('sources');
  });
});

describe('PublishPanel', () => {
  const panel = (props: Partial<Parameters<typeof PublishPanel>[0]>) =>
    renderToStaticMarkup(
      <PublishPanel
        status="draft"
        missing={[]}
        dirty={false}
        busy={null}
        canSave
        onAction={noop}
        {...props}
      />,
    );

  it('lists what is missing, each item linked to its field', () => {
    const html = panel({
      missing: [
        { path: 'translations.en.summary', code: 'required' },
        { path: 'media.cover', code: 'real_photo_required' },
      ],
    });

    expect(html).toContain(t.pendingTitle);
    expect(html).toContain('href="#field-translations-en-summary"');
    expect(html).toContain('Falta: Resumen (Inglés)');
    expect(html).toContain('href="#field-media-cover"');
    expect(html).toContain(t.pending.real_photo_required);
  });

  it('says when the place is ready and warns about unsaved changes', () => {
    const html = panel({ dirty: true });

    expect(html).toContain(t.pendingNone);
    expect(html).toContain(t.unsaved);
  });

  it('offers only the actions each status allows', () => {
    const labels = (html: string) =>
      [t.saveDraft, t.save, t.publish, t.unpublish, t.archive, t.restore].filter((label) =>
        html.includes(`>${label}</button>`),
      );

    expect(labels(panel({ status: null }))).toEqual([t.saveDraft]);
    expect(labels(panel({ status: 'draft' }))).toEqual([t.saveDraft, t.publish, t.archive]);
    expect(labels(panel({ status: 'published' }))).toEqual([t.save, t.unpublish, t.archive]);
    expect(labels(panel({ status: 'archived' }))).toEqual([t.restore]);
  });

  it('turns saving off without a Spanish name', () => {
    expect(panel({ canSave: false })).toMatch(
      new RegExp(`<button[^>]* disabled=""[^>]*>${t.saveDraft}</button>`),
    );
  });
});

describe('PlacePreview', () => {
  it('shows the page in both languages with what is on screen', () => {
    const draft = draftWith((d) => {
      d.translations.es = { ...d.translations.es, name: 'Cristo Rey', whyGo: 'La vista' };
      d.translations.en = { ...d.translations.en, name: 'Christ the King' };
    });
    const html = renderToStaticMarkup(
      <PlacePreview
        draft={draft}
        photos={[photo('a', { isCover: true })]}
        categoryName="Miradores"
      />,
    );

    expect(html).toContain('<article lang="es"');
    expect(html).toContain('<article lang="en"');
    expect(html).toContain('Cristo Rey');
    expect(html).toContain('Christ the King');
    expect(html).toContain('La vista');
    expect(html).toContain('Miradores');
    // English has no summary yet: the preview says so instead of hiding it.
    expect(html).toContain(t.previewEmpty);
    expect(html).toContain('Foto: Ana');
  });
});

describe('PhotoSources', () => {
  it('asks for credit, license and the alternative text in both languages on upload', () => {
    const html = renderToStaticMarkup(<PhotoSources city="cali" used={[]} onAdd={noop} />);

    expect(html).toContain(t.credit);
    expect(html).toContain(t.license);
    expect(html).toMatch(/<input(?=[^>]*name="photo-alt-es")(?=[^>]*required="")[^>]*>/);
    expect(html).toMatch(/<input(?=[^>]*name="photo-alt-en")(?=[^>]*required="")[^>]*>/);
    expect(html).toContain('lang="en"');
    expect(html).toContain(t.altHint);
  });
});

describe('refusing Publish with things missing', () => {
  it('says how many data are missing, in singular and plural', () => {
    expect(cannotPublishText(1)).toBe(t.cannotPublishOne);
    expect(cannotPublishText(3)).toBe(t.cannotPublishMany.replace('{n}', '3'));
  });

  it('is an alert, so a screen reader announces it', () => {
    const html = renderToStaticMarkup(<PublishBlocked count={2} />);

    expect(html).toContain('role="alert"');
    expect(html).toContain(cannotPublishText(2));
  });

  it('stays hidden until Publish is pressed, and the list can take the focus', () => {
    const html = renderToStaticMarkup(
      <PublishPanel
        status="draft"
        missing={[{ path: 'categoryId', code: 'required' }]}
        dirty={false}
        busy={null}
        canSave
        onAction={noop}
      />,
    );

    expect(html).not.toContain(cannotPublishText(1));
    expect(html).toContain('id="pending" tabindex="-1"');
  });
});
