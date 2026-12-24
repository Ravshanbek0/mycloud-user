from django.db.models.signals import post_save
from django.dispatch import receiver

from apps.support.models import TicketMessage

from .services import Kind, notify


@receiver(post_save, sender=TicketMessage)
def ticket_staff_reply(sender, instance: TicketMessage, created, **kwargs):
    if created and instance.is_staff_reply:
        ticket = instance.ticket
        notify(ticket.user_id, Kind.TICKET_REPLY, link="/admin/support/help", ticket=ticket.pk, subject=ticket.subject)
