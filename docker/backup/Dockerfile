# Puts an encrypted copy of the database in Google Drive every day, with the same script as on the phone.
# Build it from the top folder of the repository.
FROM postgres:18-trixie
LABEL org.opencontainers.image.source=https://github.com/maximtomilin/workoutlogger
COPY --from=rclone/rclone:1 /usr/local/bin/rclone /usr/local/bin/rclone
COPY server/backup.sh /app/backup.sh
ENV BACKUP_FOLDER=/backup RCLONE_CONFIG=/backup/rclone.conf
STOPSIGNAL SIGTERM
ENTRYPOINT ["sh", "/app/backup.sh"]
CMD ["daily"]
