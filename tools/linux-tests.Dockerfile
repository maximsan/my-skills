# The push checks run every test in a container of this image. The global git hooks in dotfiles/ need git 2.54 or
# later. node:26 is Debian 13, whose git is 2.47.3. Alpine's git package is newer.
FROM node:26-alpine
RUN apk add --no-cache git
