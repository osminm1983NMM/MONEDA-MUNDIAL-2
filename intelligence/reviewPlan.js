import { previewGoalPlan } from './goalPlan';
import { explainGoalPlan } from './explanation';
export function reviewGoalPlan(input) {
 const plan=previewGoalPlan(input);
 return Object.freeze({mode:'DEMO',plan,explanation:explainGoalPlan(plan),requiresHumanReview:true,executable:false});
}
