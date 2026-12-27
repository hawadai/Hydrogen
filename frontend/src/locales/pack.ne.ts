import { ne } from './ne';
import type pack from './pack.en';
import { photoNe } from './photo.ne';
import { plansNe } from './plans.ne';
import { scamNe } from './scam.ne';
import { siteNe } from './site.ne';

export default { ...ne, photo: photoNe, plans: plansNe, scam: scamNe, site: siteNe } satisfies typeof pack;
