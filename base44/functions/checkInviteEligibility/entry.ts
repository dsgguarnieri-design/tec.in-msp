import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const email = (body?.email || "").trim().toLowerCase();

    if (!email) {
      return Response.json({ error: 'E-mail é obrigatório' }, { status: 400 });
    }

    const invited = await base44.asServiceRole.entities.InvitedEmail.filter(
      { email },
      "-created_date",
      1
    );

    const isInvited = invited.length > 0 && invited[0].used !== true;

    return Response.json({
      eligible: isInvited,
      invited: isInvited
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});