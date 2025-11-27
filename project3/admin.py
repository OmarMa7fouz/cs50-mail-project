from django.contrib import admin
from .models import Email, Profile


@admin.register(Email)
class EmailAdmin(admin.ModelAdmin):
    list_display = ("id", "sender", "subject", "timestamp")
    list_filter = ("timestamp",)
    search_fields = ("subject", "body", "sender__username", "sender__email")
    autocomplete_fields = ("recipients", "read_by", "archived_by")


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "display_name")
    search_fields = ("user__username", "user__email", "display_name")


