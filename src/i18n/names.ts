// Display names for values that are ids in the data (achievements, ranks, exam pools, tiers …). The data and the
// progress record keep the English id; these helpers return the words in the current language.
import { tAny } from './core';
import { lzTopic } from './content';

export const achievementName = (a: { id: string; name: string }) => tAny(`gami.achievements.${a.id}.name`) ?? a.name;
export const achievementDesc = (a: { id: string; desc: string }) => tAny(`gami.achievements.${a.id}.desc`) ?? a.desc;
export const rankName = (name: string) => tAny(`gami.ranks.${name}`);
export const stageName = (stage: string) => tAny(`gami.stages.${stage}`);
export const dailyText = (d: { id: string }) => tAny(`gami.dailies.${d.id}`);
export const poolName = (pool: string) => tAny(`common.pool.${pool}`);
export const subjectName = (s: string) => tAny(`common.subject.${s}`);
export const tierName = (tier: string) => tAny(`common.tier.${tier}`);
export const styleName = (style: string) => tAny(`common.style.${style}`);
export const levelName = (level: number) => tAny(`common.level.${level}`);
export const qLabelName = (label: string) => tAny(`common.qlabel.${label}`);
/** A question topic (an id in progress records) in the current language. */
export const topicName = (topic: string) => (topic === 'General' ? tAny('common.topicGeneral') : lzTopic(topic));
