module AvatarsHelper
  # An inline-SVG avatar. See avatars/_avatar for the options.
  def avatar_svg(avatar, size: 64, **)
    render('avatars/avatar', avatar:, size:, **)
  end
end
