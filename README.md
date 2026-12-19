<<<<<<< HEAD
# RestoApp – Authentic Russian Cuisine

**Tagline:** Good Food. Good Mood.

A multi-page website for a Russian restaurant, built with HTML5, CSS3 and plain JavaScript (no frameworks).
This project merges the original website (logo, six category images, theme) with the full food and
beverage photo collection.

## Pages
| File | Page | Contents |
|---|---|---|
| `index.html` | Home | Hero, intro, two buttons, featured dishes, six categories, special dishes, highlights |
| `about.html` | About Us | Banner, Our Story, philosophy, mission, vision, Why Choose RestoApp?, photo strip |
| `menu.html` | Our Menu | The original six category cards plus every dish and drink, grouped by category and subcategory |
| `gallery.html` | Gallery | All 140 photos, category filters, lightbox with previous/next, captions, keyboard and swipe support |
| `contact.html` | Contact | Contact details, opening hours, social links, map placeholder, validated contact form |

## Folder structure
```
RestoApp/
├── index.html  about.html  menu.html  gallery.html  contact.html
├── css/style.css          shared styles (header, footer, all pages, responsive rules)
├── js/script.js           mobile menu, scroll reveal, footer year (all pages)
├── js/gallery.js          gallery filters and lightbox
├── js/contact.js          contact form validation
├── images/
│   ├── logo.png, category-1.jpg … category-6.jpg   (from the original site)
│   ├── hero-borscht.jpg, banner-pelmeni.jpg         (banners made from the food photos)
│   └── food_items/<category>/<subcategory>/<dish>.jpg
└── fonts/                 (empty; fonts load from Google Fonts)
```

## Images
- The food photos came as ~1.8 MB PNGs (about 250 MB in total). They were converted to JPG at a
  maximum of 900 px so the site loads quickly (about 15 MB in total). Names and folders were turned
  into web-safe lowercase names, for example
  `Traditional Fruit Drinks/Cranberry Mors.png` → `food_items/beverages/traditional-fruit-drinks/cranberry-mors.jpg`.
- Every dish name and category comes from the original file name and folder. No image was reassigned.
- These subfolders in the photo collection were empty, so they do not appear on the site:
  Traditional Dishes (Traditional Meat Dishes, Traditional Salads, Traditional Pastries, Homemade
  Specialties, Dumplings & Stuffed Dishes) and Desserts (Traditional Sweet Breads, Traditional Sweets).
  The eight Traditional Dishes photos sat directly in the category folder.
- Two photos are filed in folders that may not match the dish: "Sweet Rice Pudding" is in
  *Cottage Cheese Desserts*, and "Sweet Blini Rolls" is in *Puddings & Other Desserts*. They were kept where they were filed.

## Things to fill in (placeholders)
- **Prices:** every menu item shows `RUB —`. Edit the `dish__price` line in `menu.html`.
- **Address, phone, email, hours:** in `contact.html` and the footer of every page.
- **Story, mission, vision:** text marked `[Editable]` / in gold italics in `about.html`. No history,
  awards or achievements were invented.
- **Social links:** the `href="#"` links in `contact.html`.
- **Google Map:** in `contact.html`, replace the contents of `<div class="map">` with the `<iframe>`
  from Google Maps → Share → Embed a map.
- **Contact form:** it validates the fields and shows a confirmation, but **does not send email**.
  Connect it to a backend or a form service (e.g. Formspree) to receive messages.

## Fixes from the original
- Removed `body { min-width: 1440px }`, which caused horizontal scrolling on phones. The layout now
  works on desktop, tablet and mobile, with a hamburger menu below 900 px.
- The menu now shows real dish photos instead of the missing `images/dishes/*.jpg` files.
- Accessibility: skip link, alt text on every image, labelled buttons, keyboard-friendly lightbox,
  visible focus styles, reduced-motion support.

## Run
Open `index.html` in a browser, or use the VS Code Live Server extension.
=======
# RestoApp



## Getting started

To make it easy for you to get started with GitLab, here's a list of recommended next steps.

Already a pro? Just edit this README.md and make it your own. Want to make it easy? [Use the template at the bottom](#editing-this-readme)!

## Add your files

* [Create](https://docs.gitlab.com/user/project/repository/web_editor/#create-a-file) or [upload](https://docs.gitlab.com/user/project/repository/web_editor/#upload-a-file) files
* [Add files using the command line](https://docs.gitlab.com/topics/git/add_files/#add-files-to-a-git-repository) or push an existing Git repository with the following command:

```
cd existing_repo
git remote add origin https://gitlab.com/Deepika9532/restoapp.git
git branch -M main
git push -uf origin main
```

## Integrate with your tools

* [Set up project integrations](https://gitlab.com/Deepika9532/restoapp/-/settings/integrations)

## Collaborate with your team

* [Invite team members and collaborators](https://docs.gitlab.com/user/project/members/)
* [Create a new merge request](https://docs.gitlab.com/user/project/merge_requests/creating_merge_requests/)
* [Automatically close issues from merge requests](https://docs.gitlab.com/user/project/issues/managing_issues/#closing-issues-automatically)
* [Enable merge request approvals](https://docs.gitlab.com/user/project/merge_requests/approvals/)
* [Set auto-merge](https://docs.gitlab.com/user/project/merge_requests/auto_merge/)

## Test and Deploy

Use the built-in continuous integration in GitLab.

* [Get started with GitLab CI/CD](https://docs.gitlab.com/ci/quick_start/)
* [Analyze your code for known vulnerabilities with Static Application Security Testing (SAST)](https://docs.gitlab.com/user/application_security/sast/)
* [Deploy to Kubernetes, Amazon EC2, or Amazon ECS using Auto Deploy](https://docs.gitlab.com/topics/autodevops/requirements/)
* [Use pull-based deployments for improved Kubernetes management](https://docs.gitlab.com/user/clusters/agent/)
* [Set up protected environments](https://docs.gitlab.com/ci/environments/protected_environments/)

***

# Editing this README

When you're ready to make this README your own, just edit this file and use the handy template below (or feel free to structure it however you want - this is just a starting point!). Thanks to [makeareadme.com](https://www.makeareadme.com/) for this template.

## Suggestions for a good README

Every project is different, so consider which of these sections apply to yours. The sections used in the template are suggestions for most open source projects. Also keep in mind that while a README can be too long and detailed, too long is better than too short. If you think your README is too long, consider utilizing another form of documentation rather than cutting out information.

## Name
Choose a self-explaining name for your project.

## Description
Let people know what your project can do specifically. Provide context and add a link to any reference visitors might be unfamiliar with. A list of Features or a Background subsection can also be added here. If there are alternatives to your project, this is a good place to list differentiating factors.

## Badges
On some READMEs, you may see small images that convey metadata, such as whether or not all the tests are passing for the project. You can use Shields to add some to your README. Many services also have instructions for adding a badge.

## Visuals
Depending on what you are making, it can be a good idea to include screenshots or even a video (you'll frequently see GIFs rather than actual videos). Tools like ttygif can help, but check out Asciinema for a more sophisticated method.

## Installation
Within a particular ecosystem, there may be a common way of installing things, such as using Yarn, NuGet, or Homebrew. However, consider the possibility that whoever is reading your README is a novice and would like more guidance. Listing specific steps helps remove ambiguity and gets people to using your project as quickly as possible. If it only runs in a specific context like a particular programming language version or operating system or has dependencies that have to be installed manually, also add a Requirements subsection.

## Usage
Use examples liberally, and show the expected output if you can. It's helpful to have inline the smallest example of usage that you can demonstrate, while providing links to more sophisticated examples if they are too long to reasonably include in the README.

## Support
Tell people where they can go to for help. It can be any combination of an issue tracker, a chat room, an email address, etc.

## Roadmap
If you have ideas for releases in the future, it is a good idea to list them in the README.

## Contributing
State if you are open to contributions and what your requirements are for accepting them.

For people who want to make changes to your project, it's helpful to have some documentation on how to get started. Perhaps there is a script that they should run or some environment variables that they need to set. Make these steps explicit. These instructions could also be useful to your future self.

You can also document commands to lint the code or run tests. These steps help to ensure high code quality and reduce the likelihood that the changes inadvertently break something. Having instructions for running tests is especially helpful if it requires external setup, such as starting a Selenium server for testing in a browser.

## Authors and acknowledgment
Show your appreciation to those who have contributed to the project.

## License
For open source projects, say how it is licensed.

## Project status
If you have run out of energy or time for your project, put a note at the top of the README saying that development has slowed down or stopped completely. Someone may choose to fork your project or volunteer to step in as a maintainer or owner, allowing your project to keep going. You can also make an explicit request for maintainers.
>>>>>>> ba330f904b7245d922a406f3ca7d9a8685924ea5
